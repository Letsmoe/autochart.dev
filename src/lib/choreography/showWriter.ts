/** Has the network write a show for a song, and keeps it from piling up formations or falling into disorder. */
import { formationColors } from './formationCues';
import { sightOf } from './formationSight';
import type { PlannedStretch } from './showPlan';
import { mostRings, themePull, type ShowThemeId } from './showThemes';
import { shares, type NetworkHeader, type ShowNetwork } from './showNetwork';

/** What a row of choices says, by the names of its slots. */
export type Choices = Record<string, number>;

/** A formation for one stretch of the song. */
export interface Act {
	stretch: number;
	choices: Choices;
}

export interface Formation {
	/** Where and what it is, which stays the same for the whole song. */
	choices: Choices;
	acts: Act[];
}

export interface WritingOptions {
	/** From 0, sparse, to 1, full. */
	amount: number;
	theme: ShowThemeId;
	random: () => number;
}

const [endOfStretch, newFormation, firstRecall] = [0, 1, 2];
const temperature = 0.85;
/** Choices less likely than all the better ones together with this share are never taken. */
const likelyShare = 0.9;
/** A new formation with less than this in view is written again, up to so many times. */
const clearSight = 0.8;
const mostAttempts = 5;
const fewestRows = 2;
/** Something new is more likely at the beginning of a part, and what was there before less so. */
const [newPull, recallPull] = [2, 5];
/** Within a part, what shone right before goes on. */
const holdPull = 4;
/** Added to the scores of choices: mappers do more by hand than what looks good without them. */
const taste = {
	/** Loose heaps of pieces look like noise, so there are none. */
	scatter: -Infinity,
	single: -0.7,
	ring: 0.2,
	fewCopies: -1.4,
	layers: 1.1,
	/** Slow movement carries the show, and the light mostly stays on, which is easy on the eyes. */
	still: -2.5,
	steady: 1.5,
	blinking: -Infinity,
	white: -1.5,
	/** For each formation that already shines in the colour. */
	sameColour: -1.2
};
const fewestCopies = 4;
const amountPull = 1.6;

/** One of the likely choices, by chance. */
function drawn(scores: ArrayLike<number>, random: () => number): number {
	const chances = shares(Array.from(scores, (score) => score / temperature));
	const order = chances.map((_, choice) => choice).toSorted((a, b) => chances[b] - chances[a]);
	let sum = 0;
	const likely = order.filter((choice) => {
		const isLikely = sum < likelyShare;
		sum += chances[choice];
		return isLikely;
	});
	let left = random() * likely.reduce((total, choice) => total + chances[choice], 0);
	const found = likely.find((choice) => {
		left -= chances[choice];
		return left <= 0;
	});
	if (found === undefined) {
		return likely[0];
	}
	return found;
}

/** An even chance generator that gives the same numbers for the same seed (mulberry32). */
export function randomFrom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
	};
}

export class ShowWriter {
	private readonly header: NetworkHeader;
	private readonly formations: Formation[] = [];
	private readonly rows: number[][] = [];
	private before: number[];
	private stretch: PlannedStretch | undefined;
	/** Which stretch of the song that is. */
	private position = 0;

	constructor(
		private readonly network: ShowNetwork,
		private readonly options: WritingOptions
	) {
		this.header = network.header;
		this.before = this.header.slots.map(() => 0);
	}

	/** Every formation of the show with the stretches in which it shines. */
	write(plan: PlannedStretch[]): Formation[] {
		this.network.begin();
		plan.forEach((planned, stretch) => {
			const { input, like } = planned;
			this.stretch = planned;
			this.position = stretch;
			if (like === undefined) {
				this.writeStretch(input, stretch);
			} else {
				this.repeatStretch(input, stretch, like);
			}
		});
		return this.formations;
	}

	/** Shows what an earlier stretch showed, and lets the network know. */
	private repeatStretch(measures: number[], stretch: number, like: number): void {
		const recalled = this.formations.flatMap((formation, index) =>
			formation.acts
				.filter((act) => act.stretch === like)
				.map(({ choices }) => ({ index, choices, formation }))
		);
		recalled.forEach(({ index, choices, formation }, number) => {
			this.network.listen(this.before, measures, number);
			const steps = Math.min(this.formations.length - 1 - index, this.header.recall - 1);
			this.before = this.header.slots.map(({ name }) => choices[name]);
			this.before[0] = firstRecall + steps;
			formation.acts.push({ stretch, choices });
		});
		this.network.listen(this.before, measures, recalled.length);
		this.before = this.header.slots.map(() => 0);
	}

	private get mostRows(): number {
		return Math.round(fewestRows + this.options.amount * (this.header.most - fewestRows));
	}

	private writeStretch(measures: number[], stretch: number): void {
		const shown = new Set<number>();
		for (let number = 0; number <= this.header.most; number++) {
			const thought = this.network.listen(this.before, measures, number);
			const row = this.visibleRow(thought, shown);
			this.before = row;
			if (row[0] === endOfStretch) {
				return;
			}
			this.take(row, stretch, shown);
		}
	}

	/** The first try that is visible enough, or the most visible one. */
	private visibleRow(thought: Float32Array, shown: Set<number>): number[] {
		let best: number[] = [];
		let bestSight = -1;
		for (let attempt = 0; attempt < mostAttempts; attempt++) {
			const row = this.writeRow(thought, shown);
			if (row[0] !== newFormation) {
				return row;
			}
			const sight = sightOf(this.header, this.choicesOf(row));
			if (sight >= clearSight) {
				return row;
			}
			if (sight > bestSight) {
				[best, bestSight] = [row, sight];
			}
		}
		return best;
	}

	private choicesOf(row: number[]): Choices {
		return Object.fromEntries(this.header.slots.map(({ name }, slot) => [name, row[slot]]));
	}

	private writeRow(thought: Float32Array, shown: Set<number>): number[] {
		let operation = endOfStretch;
		this.network.choose(thought, [], (slot, scores) => {
			if (slot === 0) {
				operation = drawn(this.allowedOperations(scores, shown), this.options.random);
			}
			return 0;
		});
		if (operation === endOfStretch) {
			return this.header.slots.map(() => 0);
		}
		const fixed: (number | undefined)[] = [operation];
		if (operation >= firstRecall) {
			const known = this.rows[this.recalled(operation)];
			fixed.push(...known.slice(1, this.header.firstLive));
		}
		return this.network.choose(thought, fixed, (slot, scores) =>
			drawn(this.themed(slot, this.tidied(slot, scores, shown)), this.options.random)
		);
	}

	/** Whether it is a ring or fan, and one more of these would only make a tangle. */
	private tangles(type: number, shown: Set<number>): boolean {
		const mostAtOnce: Record<string, number> = { ring: mostRings(this.options.theme), fan: 1 };
		const name = this.header.names.types[type];
		if (!(name in mostAtOnce)) {
			return false;
		}
		const same = [...shown].filter((index) => this.formations[index].choices.type === type);
		return same.length >= mostAtOnce[name];
	}

	/** How many of the formations that shine now look the same in colour. */
	private colourUses(shown: Set<number>, colour: number): number {
		return [...shown].filter((index) => {
			const { acts } = this.formations[index];
			const { choices } = acts[acts.length - 1];
			return formationColors[choices.colour] === formationColors[colour];
		}).length;
	}

	private recalled(operation: number): number {
		return this.rows.length - 1 - (operation - firstRecall);
	}

	private allowedOperations(scores: Float32Array, shown: Set<number>): number[] {
		const isFull = shown.size >= this.mostRows;
		const { change = 0, energy = 0 } = this.stretch || {};
		const isTooEmpty = shown.size < Math.round(energy * this.mostRows);
		return Array.from(scores, (score, operation) => {
			if (operation === endOfStretch && isTooEmpty) {
				return -Infinity;
			}
			if (operation === endOfStretch) {
				return score + amountPull * (0.5 - this.options.amount);
			}
			if (isFull) {
				return -Infinity;
			}
			if (operation === newFormation) {
				return score + newPull * change;
			}
			const known = this.recalled(operation);
			if (known < 0 || shown.has(known)) {
				return -Infinity;
			}
			if (this.tangles(this.formations[known].choices.type, shown)) {
				return -Infinity;
			}
			const holding = Number(this.shoneBefore(known)) * holdPull * (1 - change);
			return score + holding - recallPull * change;
		});
	}

	private shoneBefore(index: number): boolean {
		return this.formations[index].acts.some(({ stretch }) => stretch === this.position - 1);
	}

	private themed(slot: number, scores: ArrayLike<number>): number[] {
		const { name } = this.header.slots[slot];
		return Array.from(
			scores,
			(score, choice) => score + themePull(this.header, this.options.theme, name, choice)
		);
	}

	/** The scores with what makes for a tidy and lively show. */
	private tidied(slot: number, scores: Float32Array, shown: Set<number>): ArrayLike<number> {
		const { names, tables } = this.header;
		const better = scores.slice();
		switch (this.header.slots[slot].name) {
			case 'type':
				better[names.types.indexOf('scatter')] += taste.scatter;
				better[names.types.indexOf('single')] += taste.single;
				better[names.types.indexOf('ring')] += taste.ring;
				return Array.from(better, (score, type) => {
					if (this.tangles(type, shown)) {
						return -Infinity;
					}
					return score;
				});
			case 'count':
				return better.map((score, choice) => {
					const isFew = tables.counts[choice] < fewestCopies;
					return score + Number(isFew) * taste.fewCopies;
				});
			case 'depth':
				return better.map((score, choice) => score + Number(choice > 0) * taste.layers);
			case 'move':
				better[names.moves.indexOf('still')] += taste.still;
				return better;
			case 'light':
				better[names.lights.indexOf('gate')] += taste.blinking;
				better[names.lights.indexOf('steady')] += taste.steady;
				return better;
			case 'colour':
				return better.map((score, colour) => {
					const isWhite = formationColors[colour] === 'white';
					const uses = this.colourUses(shown, colour);
					return score + Number(isWhite) * taste.white + uses * taste.sameColour;
				});
			default:
				return better;
		}
	}

	private take(row: number[], stretch: number, shown: Set<number>): void {
		const choices = this.choicesOf(row);
		let index = this.recalled(row[0]);
		if (row[0] === newFormation) {
			index = this.rows.length;
			this.rows.push(row);
			this.formations.push({ choices, acts: [] });
		}
		this.formations[index].acts.push({ stretch, choices });
		shown.add(index);
	}
}
