/**
 * Keeps every place in the picture, and the picture as a whole, from flashing more than three times in a second,
 * because that can cause seizures. `docs/elements.md` describes the rule; the mod computes the same.
 */
import { matrixNumbers } from './matrices';
import { channelNumbers, lightNumbers, type ShowPlayer } from './showPlayer';

const mostFlashesPerSecond = 3;
const eyeHeight = 1.7;

/** The view is a cube around the eye with this many fields along each edge. */
const fieldsAlongEdge = 8;
const fields = 6 * fieldsAlongEdge ** 2;
/** Comes after the fields. */
const whole = fields;
/** How many full fields make the whole picture full. */
const fieldsInPicture = 16;

/** The part of a sphere's surface, at a distance of one metre, that a field covers, and the most one thing can. */
const fieldSize = 0.03;
const mostSize = 0.5;
/** Square metres that keep what is at the eye from being endlessly large. */
const nearest = 0.01;

/** A change by this share of the brighter side, and by at least this much, is one the eye takes for a flash. */
const leastShare = 0.1;
const leastChange = 0.02;
const tolerance = 1e-9;

/** What a part of the stage counts for in the whole. */
const stageObjectSize = 0.1;

export function luminance(red: number, green: number, blue: number): number {
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Of a pure red, which is more dangerous than other colours. */
export function redness(red: number, green: number, blue: number): number {
	return Math.max(0, red - green - blue);
}

function fieldOnEdge(place: number, largest: number): number {
	const share = (place / largest + 1) / 2;
	return Math.min(fieldsAlongEdge - 1, Math.floor(share * fieldsAlongEdge));
}

function fieldOn(side: number, across: number, up: number, largest: number): number {
	const row = side * fieldsAlongEdge + fieldOnEdge(up, largest);
	return row * fieldsAlongEdge + fieldOnEdge(across, largest);
}

/** The field in which the eye sees a place, given from the eye. */
export function fieldAt(x: number, y: number, z: number): number {
	const [sizeX, sizeY, sizeZ] = [Math.abs(x), Math.abs(y), Math.abs(z)];
	const largest = Math.max(sizeX, sizeY, sizeZ, tolerance);
	if (largest === sizeX) {
		return fieldOn(2 + Number(x >= 0), z, y, largest);
	}
	if (largest === sizeY) {
		return fieldOn(4 + Number(y >= 0), x, z, largest);
	}
	return fieldOn(Number(z >= 0), x, y, largest);
}

/** The brightest a field may become without that being a flash. */
function mostWithoutFlash(low: number): number {
	return Math.max(low + leastChange, low / (1 - leastShare));
}

/** One kind of light, in every field and in the whole. */
class Flashes {
	/** What stays or goes on in the fields, and what is added to them, if nothing is held back. */
	readonly base = new Float64Array(fields + 1);
	readonly rise = new Float64Array(fields + 1);
	/** How much of what is added may be shown. */
	readonly gains = new Float64Array(fields + 1).fill(1);
	/** What is shown in the end. */
	readonly shown = new Float64Array(fields + 1);
	private readonly low = new Float64Array(fields + 1);
	private readonly high = new Float64Array(fields + 1);
	private readonly isRising = new Uint8Array(fields + 1);
	/** The last flashes of every field, the oldest one first. */
	private readonly seconds = new Float64Array((fields + 1) * mostFlashesPerSecond);

	start(): void {
		this.base.fill(0);
		this.rise.fill(0);
		this.shown.fill(0);
	}

	/** What was shown before does not count any more. */
	reset(): void {
		this.high.fill(0);
		this.isRising.fill(1);
		this.seconds.fill(-Infinity);
		this.gains.fill(1);
	}

	allow(now: number): void {
		for (let field = 0; field <= fields; field++) {
			this.gains[field] = this.gainOf(field, now);
		}
	}

	follow(now: number): void {
		for (let field = 0; field <= fields; field++) {
			this.followField(field, this.shown[field], now);
		}
	}

	private gainOf(field: number, now: number): number {
		const oldest = this.seconds[field * mostFlashesPerSecond];
		if (this.isRising[field] === 1 || now - oldest >= 1 - tolerance) {
			return 1;
		}
		const room = mostWithoutFlash(this.low[field]) - this.base[field];
		if (this.rise[field] <= room) {
			return 1;
		}
		return Math.max(0, room / this.rise[field]);
	}

	private followField(field: number, light: number, now: number): void {
		if (this.isRising[field] === 1) {
			const high = Math.max(this.high[field], light);
			this.high[field] = high;
			if (light < high - Math.max(leastChange, leastShare * high)) {
				this.isRising[field] = 0;
				this.low[field] = light;
			}
			return;
		}
		this.low[field] = Math.min(this.low[field], light);
		if (light <= mostWithoutFlash(this.low[field]) * (1 + tolerance)) {
			return;
		}
		this.isRising[field] = 1;
		this.high[field] = light;
		const at = field * mostFlashesPerSecond;
		this.seconds.copyWithin(at, at + 1, at + mostFlashesPerSecond);
		this.seconds[at + mostFlashesPerSecond - 1] = now;
	}
}

/** What single lights show of one kind of light. */
class LightList {
	readonly wanted: Float64Array;
	readonly shown: Float64Array;
	readonly flashes = new Flashes();

	constructor(count: number) {
		this.wanted = new Float64Array(count);
		this.shown = new Float64Array(count);
	}

	add(index: number, field: number, share: number): void {
		const [wanted, before] = [this.wanted[index], this.shown[index]];
		const [base, rise] = [Math.min(wanted, before), Math.max(0, wanted - before)];
		const { flashes } = this;
		if (field !== whole) {
			flashes.base[field] += base;
			flashes.rise[field] += rise;
		}
		flashes.base[whole] += base * share;
		flashes.rise[whole] += rise * share;
	}

	/** The share of a light's brightness that may be shown. */
	allowed(index: number, field: number): number {
		const [wanted, before] = [this.wanted[index], this.shown[index]];
		if (wanted <= before || wanted === 0) {
			return 1;
		}
		const gain = Math.min(this.flashes.gains[field], this.flashes.gains[whole]);
		return (before + (wanted - before) * gain) / wanted;
	}

	show(index: number, field: number, share: number, brightness: number): void {
		const light = this.wanted[index] * brightness;
		this.shown[index] = light;
		if (field !== whole) {
			this.flashes.shown[field] += light;
		}
		this.flashes.shown[whole] += light * share;
	}

	showAll(): void {
		this.shown.set(this.wanted);
	}
}

export class FlashLimit {
	/** For each copy of the player, how much of its brightness is shown. */
	readonly shares: Float32Array;
	/** For each of the player's stage objects. */
	readonly stageShares: Float32Array;
	/** How bright the stage's own lights are in the end. */
	stageBrightness = 1;
	private readonly count: number;
	private readonly kinds: [LightList, LightList];
	private readonly fieldOf: Uint16Array;
	private isFresh = true;

	/** `sizes` say how much light each copy's shape gives, compared to a piece as large as the shape's scale. */
	constructor(
		private readonly player: ShowPlayer,
		private readonly sizes: ArrayLike<number>
	) {
		const { copies, stage } = player;
		this.shares = new Float32Array(copies.length).fill(1);
		this.stageShares = new Float32Array(stage.copies.length).fill(1);
		this.count = copies.length + stage.copies.length + 1;
		this.kinds = [new LightList(this.count), new LightList(this.count)];
		this.fieldOf = new Uint16Array(this.count).fill(whole);
	}

	/** What comes next has nothing to do with what was shown. */
	reset(): void {
		this.isFresh = true;
	}

	/**
	 * Looks at what the player shows. `seconds` are those the viewer lives through, however fast the song is
	 * played. A still picture has none and shows exactly what is asked for.
	 */
	apply(stageBrightness: number, seconds: number | undefined): void {
		this.look(stageBrightness);
		if (this.isFresh || seconds === undefined) {
			this.kinds.forEach((kind) => {
				kind.flashes.reset();
				kind.showAll();
			});
			this.isFresh = seconds === undefined;
		}
		this.kinds.forEach((kind) => kind.flashes.start());
		for (let index = 0; index < this.count; index++) {
			this.kinds.forEach((kind) => kind.add(index, this.fieldOf[index], this.shareOf(index)));
		}
		this.kinds.forEach((kind) => kind.flashes.allow(seconds || 0));
		for (let index = 0; index < this.count; index++) {
			this.show(index);
		}
		this.stageBrightness = stageBrightness * this.stageShare;
		this.kinds.forEach((kind) => kind.flashes.follow(seconds || 0));
	}

	private stageShare = 1;

	/** How much a light counts in the whole. */
	private shareOf(index: number): number {
		if (index < this.player.copies.length) {
			return 1 / fieldsInPicture;
		}
		return 1;
	}

	private show(index: number): void {
		const [light, red] = this.kinds;
		const field = this.fieldOf[index];
		const share = Math.min(light.allowed(index, field), red.allowed(index, field));
		light.show(index, field, this.shareOf(index), share);
		red.show(index, field, this.shareOf(index), share);
		const { length } = this.player.copies;
		if (index < length) {
			this.shares[index] = share;
			return;
		}
		if (index < this.count - 1) {
			this.stageShares[index - length] = share;
			return;
		}
		this.stageShare = share;
	}

	private look(stageBrightness: number): void {
		const { copies, stage, brightness } = this.player;
		for (let index = 0; index < copies.length; index++) {
			if (brightness[index] === 0) {
				this.want(index, 0, 0);
			} else {
				this.lookAt(index);
			}
		}
		stage.copies.forEach((copy, index) => {
			if (copy.brightness === undefined && copy.color === undefined) {
				return;
			}
			const [red, green, blue] = copy.color || [1, 1, 1];
			let size = stageObjectSize;
			if (copy.brightness !== undefined) {
				size *= copy.brightness;
			}
			const at = copies.length + index;
			this.want(at, luminance(red, green, blue) * size, redness(red, green, blue) * size);
		});
		this.want(this.count - 1, stageBrightness, 0);
	}

	private want(index: number, light: number, red: number): void {
		this.kinds[0].wanted[index] = light;
		this.kinds[1].wanted[index] = red;
	}

	private lookAt(index: number): void {
		const { matrices, areas, lights, copies } = this.player;
		const place = index * matrixNumbers + 9;
		const [x, y, z] = [matrices[place], matrices[place + 1] - eyeHeight, matrices[place + 2]];
		const seen = (areas[index] * this.sizes[index]) / (x * x + y * y + z * z + nearest);
		const size = Math.min(seen, mostSize) / fieldSize;
		const { length } = copies[index].channels;
		const mean = [0, 0, 0];
		for (let channel = 0; channel < length; channel++) {
			const at = index * lightNumbers + channel * channelNumbers;
			mean[0] += lights[at] / length;
			mean[1] += lights[at + 1] / length;
			mean[2] += lights[at + 2] / length;
		}
		const [red, green, blue] = mean;
		this.fieldOf[index] = fieldAt(x, y, z);
		this.want(index, luminance(red, green, blue) * size, redness(red, green, blue) * size);
	}
}
