/**
 * The site's own cut sound, calculated from scratch: a soft swish that leads into the cut, a sharp bright
 * crack with a few smaller ones right behind it, and the room, which goes on for most of a second. All of it is
 * noise; nothing rings.
 */

/** From the start of the sound to its cut. */
export const swishSeconds = 0.14;

export interface CutShape {
	/** From the cut to the end of the sound. */
	seconds: number;
	/** How many times as fast as in the open the room falls silent. */
	fading: number;
	/** Around 1; makes the variants differ. */
	pitch: number;
	/** How strongly the room answers once more, half a second after the cut. */
	answer: number;
}

interface Crack {
	/** Since the cut. */
	seconds: number;
	level: number;
	fading: number;
}

type LevelAt = (sinceCut: number) => number;

const loudestSample = 0.75;
const crackAttackSeconds = 0.001;
const roomAttackSeconds = 0.004;
const cracksSeconds = 0.14;
const cracksFading = 12;
const crackGapSeconds = { least: 0.006, most: 0.024 };
const answerAt = 0.49;
const answerWidth = 0.07;
/** The late room is quieter than its fall alone makes it: from when, by how much at most, and how soon. */
const lateRoom = { from: 0.15, decibels: 7.85, seconds: 0.312 };
/** The share of the sound, at its end, over which it fades out. */
const fadeOutShare = 0.25;

/** Frequencies, levels, and by how many decibels the room gets quieter in a second. */
const swish = {
	deep: { from: 120, to: 210, level: 1.1 },
	middle: { from: 380, to: 1400, level: 0.75 },
	bright: { from: 2300, to: 8000, level: 0.45 }
};
const cut = {
	middle: { from: 600, to: 2200, level: 1 },
	bright: { from: 2300, to: 9500, level: 2 }
};
const room = [
	{ from: 120, to: 210, level: 1.1, fall: 27 },
	{ from: 250, to: 600, level: 0.36, fall: 28 },
	{ from: 700, to: 2200, level: 0.68, fall: 29 },
	{ from: 2300, to: 5500, level: 0.98, fall: 35 }
];
const answerBand = { from: 700, to: 3500, level: 0.5 };

/** Lets through what is below a frequency. */
class LowPass {
	private value = 0;
	private readonly share: number;

	constructor(sampleRate: number, hertz: number) {
		this.share = 1 - Math.exp((-2 * Math.PI * hertz) / sampleRate);
	}

	next(sample: number): number {
		this.value += (sample - this.value) * this.share;
		return this.value;
	}
}

/** Noise between two frequencies, about as loud for every width. */
class NoiseBand {
	private readonly upper: LowPass[];
	private readonly lower: LowPass[];
	private readonly gain: number;

	constructor(sampleRate: number, { from, to }: { from: number; to: number }) {
		this.upper = [1, 2, 3].map(() => new LowPass(sampleRate, to));
		this.lower = [1, 2].map(() => new LowPass(sampleRate, from));
		this.gain = Math.sqrt(sampleRate / 2 / (to - from));
	}

	next(): number {
		const noise = (Math.random() * 2 - 1) * this.gain;
		const below = this.upper.reduce((sample, filter) => filter.next(sample), noise);
		return this.lower.reduce((sample, filter) => sample - filter.next(sample), below);
	}
}

function between(least: number, most: number): number {
	return least + (most - least) * Math.random();
}

/** The cut itself and the smaller cracks behind it. */
function cracksOf(): Crack[] {
	const cracks = [{ seconds: 0, level: 1, fading: 22 }];
	let next = between(0.018, 0.03);
	while (next < cracksSeconds) {
		cracks.push({
			seconds: next,
			level: between(0.4, 1.45) * Math.exp(-next * cracksFading),
			fading: between(110, 260)
		});
		next += between(crackGapSeconds.least, crackGapSeconds.most);
	}
	return cracks;
}

function crackLevel(cracks: readonly Crack[], sinceCut: number): number {
	let level = 0;
	for (const crack of cracks) {
		const since = sinceCut - crack.seconds;
		if (since >= 0) {
			const attack = Math.min(1, since / crackAttackSeconds);
			level = Math.max(level, attack * crack.level * Math.exp(-since * crack.fading));
		}
	}
	return level;
}

/** Rises quickly to a soft level, a little further up to the cut, and is gone soon after it. */
function swishLevel(sinceCut: number): number {
	if (sinceCut > 0) {
		return Math.exp(-sinceCut * 30);
	}
	const start = Math.min(1, (sinceCut + swishSeconds) / 0.05);
	return start * (0.6 + 0.4 * (1 + sinceCut / swishSeconds) ** 3);
}

/** Is strongest well before the cut. */
function deepSwishLevel(sinceCut: number): number {
	const nearness = (sinceCut + 0.07) / 0.045;
	return Math.exp(-(nearness ** 2));
}

function roomLevel(sinceCut: number, decibelsPerSecond: number): number {
	if (sinceCut < 0) {
		return 0;
	}
	return Math.min(1, sinceCut / roomAttackSeconds) * 10 ** ((-decibelsPerSecond * sinceCut) / 20);
}

/** What is taken off the late room. */
function lateLevel(sinceCut: number, fading: number): number {
	const late = Math.max(0, sinceCut - lateRoom.from) * fading;
	const decibels = lateRoom.decibels * (1 - Math.exp(-late / lateRoom.seconds));
	return 10 ** (-decibels / 20);
}

function answerLevel(sinceCut: number): number {
	return Math.exp(-(((sinceCut - answerAt) / answerWidth) ** 2));
}

/** Adds noise of some frequencies to a sound, as loud as wanted at each moment. */
function addNoise(
	sound: Float32Array,
	sampleRate: number,
	{ from, to, level }: { from: number; to: number; level: number },
	levelAt: LevelAt
): void {
	const band = new NoiseBand(sampleRate, { from, to });
	for (let index = 0; index < sound.length; index++) {
		sound[index] += band.next() * level * levelAt(index / sampleRate - swishSeconds);
	}
}

function cutSamples(length: number, sampleRate: number, shape: CutShape): Float32Array {
	const { pitch, fading, answer } = shape;
	const sound = new Float32Array(length);
	const add = (band: { from: number; to: number; level: number }, levelAt: LevelAt) => {
		const { from, to, level } = band;
		addNoise(sound, sampleRate, { from: from * pitch, to: to * pitch, level }, levelAt);
	};
	const cracks = cracksOf();
	add(swish.deep, deepSwishLevel);
	add(swish.middle, swishLevel);
	add(swish.bright, swishLevel);
	add(cut.middle, (sinceCut) => crackLevel(cracks, sinceCut));
	add(cut.bright, (sinceCut) => crackLevel(cracks, sinceCut));
	const late = (sinceCut: number) => lateLevel(sinceCut, fading);
	room.forEach((band) =>
		add(band, (sinceCut) => roomLevel(sinceCut, band.fall * fading) * late(sinceCut))
	);
	add(answerBand, (sinceCut) => answer * answerLevel(sinceCut) * late(sinceCut));
	return sound;
}

/** One channel, at most `loudestSample` loud and silent at its end. */
export function drawOwnCutSound(sampleRate: number, shape: CutShape): Float32Array<ArrayBuffer> {
	const length = Math.round((swishSeconds + shape.seconds) * sampleRate);
	const sound = cutSamples(length, sampleRate, shape);
	const peak = sound.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
	const fadeOutSeconds = shape.seconds * fadeOutShare;
	return Float32Array.from(sound, (sample, index) => {
		const secondsLeft = (length - 1 - index) / sampleRate;
		return (sample / peak) * loudestSample * Math.min(1, secondsLeft / fadeOutSeconds);
	});
}
