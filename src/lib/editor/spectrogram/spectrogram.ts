/** Works out how loud every pitch of a song is over time. */
import { FourierTransform } from '#lib/preview/fourierTransform.ts';

export const framesPerSecond = 100;
/** Pitches from low to high, the same musical distance apart. */
export const rowCount = 80;

const pitchLimits = [40, 10_000];
const transformSize = 1024;
/** What is this much quieter than the loudest moment is shown as silent. */
const shownDecibels = 60;
/** Highs carry less energy than lows that sound as loud. */
const decibelsPerOctave = 3;

export interface Spectrogram {
	frameCount: number;
	/** From 0, silent, to 255, the loudest. All rows of the first frame, then those of the second. */
	levels: Uint8Array;
}

interface Row {
	/** Counted in the frequencies of the transform, with fractions. */
	from: number;
	to: number;
	boostDecibels: number;
}

/** Where the row for a pitch lies, from 0 at the lowest. */
export function rowOfHertz(hertz: number): number {
	const [lowest, highest] = pitchLimits;
	return (rowCount * Math.log(hertz / lowest)) / Math.log(highest / lowest);
}

function rowsAt(sampleRate: number): Row[] {
	const [lowest, highest] = pitchLimits;
	const hertzAt = (row: number) => lowest * (highest / lowest) ** (row / rowCount);
	return Array.from({ length: rowCount }, (_, row) => ({
		from: (hertzAt(row) * transformSize) / sampleRate,
		to: (hertzAt(row + 1) * transformSize) / sampleRate,
		boostDecibels: decibelsPerOctave * Math.log2(hertzAt(row) / lowest)
	}));
}

/** Low rows are narrower than the transform tells apart and lie between two of its frequencies. */
function powerOf({ from, to }: Row, powers: Float32Array): number {
	if (to - from < 1) {
		const middle = (from + to) / 2;
		const below = Math.floor(middle);
		return powers[below] + (powers[below + 1] - powers[below]) * (middle - below);
	}
	let sum = 0;
	const [first, end] = [Math.round(from), Math.round(to)];
	for (let index = first; index < end; index++) {
		sum += powers[index];
	}
	return sum / (end - first);
}

function decibelsOf(samples: Float32Array, sampleRate: number, frameCount: number): Float32Array {
	const transform = new FourierTransform(transformSize);
	const powers = new Float32Array(transformSize / 2);
	const rows = rowsAt(sampleRate);
	const decibels = new Float32Array(frameCount * rowCount);
	for (let frame = 0; frame < frameCount; frame++) {
		const middle = Math.round(((frame + 0.5) / framesPerSecond) * sampleRate);
		transform.powers(samples, middle - transformSize / 2, powers);
		rows.forEach((row, index) => {
			const power = Math.max(powerOf(row, powers), 1e-12);
			decibels[frame * rowCount + index] = 10 * Math.log10(power) + row.boostDecibels;
		});
	}
	return decibels;
}

/** A song whose loudest moment is quieter than this is shown darker. */
const quietSongDecibels = -30;

export function spectrogramOf(samples: Float32Array, sampleRate: number): Spectrogram {
	const frameCount = Math.ceil((samples.length / sampleRate) * framesPerSecond);
	const decibels = decibelsOf(samples, sampleRate, frameCount);
	const loudest = decibels.reduce((most, value) => Math.max(most, value), quietSongDecibels);
	const levels = new Uint8Array(decibels.length);
	decibels.forEach((value, index) => {
		levels[index] = Math.max(0, Math.round(255 * (1 + (value - loudest) / shownDecibels)));
	});
	return { frameCount, levels };
}
