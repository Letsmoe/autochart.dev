/**
 * What the choreography network hears of a song: a few numbers for every stretch of 8 beats. The training reads its
 * songs with this file too, so that both hear the same.
 */

/** Samples in a second. Songs are decoded to this, with one channel. */
export const measureRate = 22_050;
export const stretchBeats = 8;
export const measuresPerStretch = 22;

const bandCount = 3;
const lowPassHertz = [160, 2500];
const quietestDecibels = -48;

/** Of one beat: how loud the lows, the middle and the highs are, and how much they swell. */
interface BeatMeasure {
	bands: number[];
	onsets: number;
}

function smoothing(hertz: number): number {
	return 1 - Math.exp((-2 * Math.PI * hertz) / measureRate);
}

const [lowShare, middleShare] = lowPassHertz.map(smoothing);
const envelopeShare = smoothing(12);

/** Adds up every beat's energy with two simple filters in one pass. */
function measureBeats(samples: Float32Array, beatSeconds: ArrayLike<number>, count: number) {
	let [low, middle, envelope] = [0, 0, 0];
	return Array.from({ length: count }, (_, beat): BeatMeasure => {
		const sums = Array<number>(bandCount).fill(0);
		let onsets = 0;
		const first = Math.floor(beatSeconds[beat] * measureRate);
		const end = Math.min(samples.length, Math.floor(beatSeconds[beat + 1] * measureRate));
		for (let index = first; index < end; index++) {
			const sample = samples[index];
			low += lowShare * (sample - low);
			middle += middleShare * (sample - middle);
			sums[0] += low * low;
			sums[1] += (middle - low) ** 2;
			sums[2] += (sample - middle) ** 2;
			const swell = Math.abs(sample) - envelope;
			envelope += envelopeShare * swell;
			onsets += Math.max(0, swell);
		}
		const length = Math.max(1, end - first);
		return { bands: sums.map((sum) => Math.sqrt(sum / length)), onsets: onsets / length };
	});
}

/** From 0, about silent, to 1, as loud as the loudest. */
function level(value: number, loudest: number): number {
	const decibels = 20 * Math.log10(Math.max(value, 1e-6) / Math.max(loudest, 1e-6));
	return Math.min(1, Math.max(0, 1 - decibels / quietestDecibels));
}

function mean(values: number[]): number {
	return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function distance(first: number[], second: number[]): number {
	return mean(first.map((value, index) => Math.abs(value - second[index])));
}

function levelsOf(beats: BeatMeasure[]): number[][] {
	const loudest = Array.from({ length: bandCount }, (_, band) =>
		Math.max(...beats.map(({ bands }) => bands[band]), 1e-6)
	);
	const strongest = Math.max(...beats.map(({ onsets }) => onsets), 1e-6);
	return beats.map(({ bands, onsets }) => [
		...bands.map((value, band) => level(value, loudest[band])),
		level(onsets, strongest)
	]);
}

function stretchMeasures(stretches: number[][][], index: number): number[] {
	const averages = (at: number) =>
		Array.from({ length: bandCount + 1 }, (_, part) =>
			mean(stretches[at].map((beat) => beat[part]))
		);
	const now = averages(index);
	const before = averages(Math.max(0, index - 1));
	const after = averages(Math.min(stretches.length - 1, index + 1));
	const earlier = Array.from({ length: Math.max(0, index - 1) }, (_, at) =>
		distance(now, averages(at))
	);
	return [
		...stretches[index].map((beat) => mean(beat.slice(0, bandCount))),
		...now,
		mean(now) - mean(before),
		mean(after) - mean(now),
		distance(now, before),
		Math.min(1, ...earlier),
		index / Math.max(1, stretches.length - 1),
		Number(index === 0),
		index % 2,
		Math.floor(index / 2) % 2,
		Math.floor(index / 4) % 2,
		Number(index === stretches.length - 1)
	];
}

/** `beatSeconds` is when each beat begins, and when the last one ends. */
export function songMeasures(samples: Float32Array, beatSeconds: ArrayLike<number>): number[][] {
	const stretchCount = Math.floor((beatSeconds.length - 1) / stretchBeats);
	const beats = levelsOf(measureBeats(samples, beatSeconds, stretchCount * stretchBeats));
	const stretches = Array.from({ length: stretchCount }, (_, index) =>
		beats.slice(index * stretchBeats, (index + 1) * stretchBeats)
	);
	return stretches.map((_, index) => stretchMeasures(stretches, index));
}
