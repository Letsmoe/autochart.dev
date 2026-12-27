/**
 * A small network that was trained on the light shows of mappers. It writes a show row by row: a row brings in a
 * formation or one from before, and says how it shines and moves for 8 beats, one choice after the other.
 */

interface Part {
	kind: 'float' | 'small';
	rows: number;
	columns: number;
	/** Its first byte, counted from the end of the header. */
	at: number;
}

export interface Slot {
	name: string;
	choices: number;
}

/** What the numbers of the choices stand for, in metres, beats and degrees. */
export interface ChoiceTables {
	counts: number[];
	depths: number[];
	lengths: number[];
	thick: number[];
	spots: number[];
	away: number[];
	steps: number[];
	periods: number[];
	stagger: number[];
	peaks: number[];
	leans: number[];
	tilts: number[];
}

export interface NetworkHeader {
	width: number;
	layers: number;
	heads: number;
	inner: number;
	slots: Slot[];
	/** The first slot that is chosen anew for a formation from before. */
	firstLive: number;
	/** How many formations back a row can reach. */
	recall: number;
	/** Rows in a stretch. */
	most: number;
	parts: Record<string, Part>;
	tables: ChoiceTables;
	names: Record<'lights' | 'moves' | 'types' | 'classes', string[]>;
	amounts: Record<string, number[]>;
}

interface Table {
	rows: number;
	columns: number;
	values: Float32Array;
}

interface Layer {
	weights: Table;
	offsets: Float32Array;
}

interface Block {
	before: Layer;
	attention: Layer;
	out: Layer;
	after: Layer;
	up: Layer;
	down: Layer;
	/** Of the rows so far. */
	keys: Float32Array[];
	values: Float32Array[];
}

const headerLengthBytes = 4;
/** Rows the network looks back on, as in its training. */
const memoryRows = 256;
const normSafety = 1e-5;
const mostNumber = 7;

function readTable(bytes: ArrayBuffer, start: number, part: Part): Table {
	const { rows, columns, kind } = part;
	const at = start + part.at;
	if (kind === 'float') {
		return { rows, columns, values: new Float32Array(bytes.slice(at, at + columns * 4)) };
	}
	const scales = new Float32Array(bytes.slice(at, at + rows * 4));
	const small = new Int8Array(bytes, at + rows * 4, rows * columns);
	const values = Float32Array.from(
		small,
		(value, index) => value * scales[Math.floor(index / columns)]
	);
	return { rows, columns, values };
}

function applied({ weights, offsets }: Layer, input: Float32Array): Float32Array {
	const { rows, columns, values } = weights;
	const output = new Float32Array(rows);
	for (let row = 0; row < rows; row++) {
		let sum = offsets[row];
		const at = row * columns;
		for (let column = 0; column < columns; column++) {
			sum += values[at + column] * input[column];
		}
		output[row] = sum;
	}
	return output;
}

/** Abramowitz and Stegun 7.1.26. */
function errorFunction(value: number): number {
	const share = 1 / (1 + 0.3275911 * Math.abs(value));
	const series =
		share *
		(0.254829592 +
			share *
				(-0.284496736 + share * (1.421413741 + share * (-1.453152027 + share * 1.061405429))));
	return Math.sign(value) * (1 - series * Math.exp(-value * value));
}

function softened(values: Float32Array): Float32Array {
	return values.map((value) => 0.5 * value * (1 + errorFunction(value / Math.SQRT2)));
}

function normalized({ weights, offsets }: Layer, input: Float32Array): Float32Array {
	const mean = input.reduce((sum, value) => sum + value, 0) / input.length;
	const variance = input.reduce((sum, value) => sum + (value - mean) ** 2, 0) / input.length;
	const deviation = Math.sqrt(variance + normSafety);
	return input.map(
		(value, index) => ((value - mean) / deviation) * weights.values[index] + offsets[index]
	);
}

function addRow(target: Float32Array, { columns, values }: Table, row: number): void {
	for (let column = 0; column < columns; column++) {
		target[column] += values[row * columns + column];
	}
}

function addTo(target: Float32Array, values: Float32Array): void {
	values.forEach((value, index) => (target[index] += value));
}

/** Chooses one of a slot's choices from their scores. */
export type Chooser = (slot: number, scores: Float32Array) => number;

export class ShowNetwork {
	readonly header: NetworkHeader;
	private readonly parts = new Map<string, Table>();
	private readonly blocks: Block[];
	/** The first choice of each slot among those of all slots. */
	private readonly firstChoices: number[];
	private readonly slopes: Float32Array;

	constructor(file: ArrayBuffer) {
		const length = new DataView(file).getUint32(0, true);
		const text = new TextDecoder().decode(new Uint8Array(file, headerLengthBytes, length));
		this.header = JSON.parse(text) as NetworkHeader;
		for (const [name, part] of Object.entries(this.header.parts)) {
			this.parts.set(name, readTable(file, headerLengthBytes + length, part));
		}
		this.blocks = Array.from({ length: this.header.layers }, (_, index) => this.block(index));
		this.slopes = this.table('slope').values.map(Math.exp);
		let first = 0;
		this.firstChoices = this.header.slots.map(({ choices }) => {
			first += choices;
			return first - choices;
		});
	}

	/** Forgets the song before. */
	begin(): void {
		this.blocks.forEach((block) => {
			block.keys = [];
			block.values = [];
		});
	}

	/** What the network makes of the row before and of the stretch; `number` counts the rows of the stretch. */
	listen(before: number[], measures: number[], number: number): Float32Array {
		const thought = new Float32Array(this.header.width);
		const rows = this.table('row.weight');
		before.forEach((choice, slot) => addRow(thought, rows, this.firstChoices[slot] + choice));
		const heard = softened(applied(this.layer('hear.0'), Float32Array.from(measures)));
		addTo(thought, applied(this.layer('hear.2'), heard));
		addRow(thought, this.table('number.weight'), Math.min(number, mostNumber));
		this.blocks.forEach((block) => this.think(block, thought));
		return applied(this.layer('start'), normalized(this.layer('end'), thought));
	}

	/** Chooses a whole row; `fixed` are the slots that are known already. */
	choose(thought: Float32Array, fixed: (number | undefined)[], chooser: Chooser): number[] {
		const chosen = this.table('chosen.weight');
		const soFar = thought.slice();
		return this.header.slots.map((_, slot) => {
			let choice = fixed[slot];
			if (choice === undefined) {
				choice = chooser(slot, this.scores(soFar, slot));
			}
			addRow(soFar, chosen, this.firstChoices[slot] + choice);
			return choice;
		});
	}

	private scores(soFar: Float32Array, slot: number): Float32Array {
		const mixed = soFar.slice();
		addRow(mixed, this.table('slot.weight'), slot);
		addTo(mixed, softened(applied(this.layer('mix'), softened(mixed))));
		const { weights, offsets } = this.layer('score');
		const first = this.firstChoices[slot];
		const { choices } = this.header.slots[slot];
		const { columns } = weights;
		const values = weights.values.subarray(first * columns, (first + choices) * columns);
		return applied(
			{ weights: { rows: choices, columns, values }, offsets: offsets.subarray(first) },
			mixed
		);
	}

	private think(block: Block, thought: Float32Array): void {
		addTo(thought, applied(block.out, this.attend(block, normalized(block.before, thought))));
		const wide = softened(applied(block.up, normalized(block.after, thought)));
		addTo(thought, applied(block.down, wide));
	}

	private attend(block: Block, input: Float32Array): Float32Array {
		const { width, heads } = this.header;
		const all = applied(block.attention, input);
		const query = all.subarray(0, width);
		block.keys.push(all.slice(width, 2 * width));
		block.values.push(all.slice(2 * width));
		if (block.keys.length > memoryRows) {
			block.keys.shift();
			block.values.shift();
		}
		const output = new Float32Array(width);
		for (let head = 0; head < heads; head++) {
			this.attendWith(head, block, query, output);
		}
		return output;
	}

	private attendWith(head: number, block: Block, query: Float32Array, output: Float32Array): void {
		const size = this.header.width / this.header.heads;
		const [first, end] = [head * size, (head + 1) * size];
		const latest = block.keys.length - 1;
		const scores = block.keys.map((key, row) => {
			let sum = 0;
			for (let index = first; index < end; index++) {
				sum += key[index] * query[index];
			}
			return sum / Math.sqrt(size) - (latest - row) * this.slopes[head];
		});
		shares(scores).forEach((share, row) => {
			for (let index = first; index < end; index++) {
				output[index] += share * block.values[row][index];
			}
		});
	}

	private table(name: string): Table {
		const table = this.parts.get(name);
		if (table === undefined) {
			throw new Error(`The show network lacks ${name}.`);
		}
		return table;
	}

	private layer(name: string): Layer {
		return { weights: this.table(`${name}.weight`), offsets: this.table(`${name}.bias`).values };
	}

	private block(index: number): Block {
		const layer = (name: string) => this.layer(`blocks.${index}.${name}`);
		return {
			before: layer('a'),
			attention: layer('qkv'),
			out: layer('out'),
			after: layer('b'),
			up: layer('up'),
			down: layer('down'),
			keys: [],
			values: []
		};
	}
}

/** Scores as shares that add up to 1. */
export function shares(scores: ArrayLike<number>): number[] {
	const list = Array.from(scores);
	const highest = Math.max(...list);
	const powers = list.map((score) => Math.exp(score - highest));
	const sum = powers.reduce((total, power) => total + power, 0);
	return powers.map((power) => power / sum);
}
