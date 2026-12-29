/**
 * How the bars beside the track follow the song, as in the game: 64 frequencies of the moment, each with a bar of
 * its own. They are worked out for the whole song ahead of time, so that a moment always shows the same bars.
 */
import { FourierTransform } from './fourierTransform';

export const barCount = 64;

/** The rate the game plays at. Its bars are the frequencies of a very short piece, 375 Hz apart. */
const sampleRate = 48_000;
const pieceSize = 2 * barCount;
const blackmanHarrisWindow = [0.35875, -0.48829, 0.14128, -0.01168];
/** How often the bars are worked out, about as often as a headset draws. */
export const stepsPerSecond = 72;
/** A larger rise is taken over at once. */
const suddenRise = 0.1;
/** The share of the way to the new value that a bar covers in a second. */
const risePerSecond = 12;
const fallPerSecond = 6;

/** Levels are kept as whole numbers of this size. */
const smallestLevel = 1 / 8192;
const mostLevel = 7.9;

/** Longer songs would take too much memory while they are decoded. */
const largestSongBytes = 25_000_000;
/** How long the page may be kept from answering. */
const workMilliseconds = 6;

/** What an average song shows, for pictures without one. */
export const restingLevels = Float32Array.from(
	{ length: barCount },
	(_, bar) => 0.75 * Math.exp(-bar / 16) * Math.min(1, 0.6 + bar * 0.4)
);

/** The next level of a bar, one step after `level`. */
export function followed(level: number, wanted: number): number {
	const way = wanted - level;
	if (way > suddenRise) {
		return wanted;
	}
	if (way > 0) {
		return level + (way * risePerSecond) / stepsPerSecond;
	}
	return level + (way * fallPerSecond) / stepsPerSecond;
}

/** The bars of a whole song, step by step. */
export class SongBars {
	readonly stepCount: number;
	private readonly kept: Uint16Array;
	private readonly transform = new FourierTransform(pieceSize, blackmanHarrisWindow);
	private readonly powers = new Float32Array(barCount);
	private readonly levels = new Float32Array(barCount);
	private doneSteps = 0;

	constructor(
		private samples: Float32Array,
		private readonly rate = sampleRate
	) {
		this.stepCount = Math.ceil((samples.length / rate) * stepsPerSecond) + 1;
		this.kept = new Uint16Array(this.stepCount * barCount);
	}

	get isDone(): boolean {
		return this.doneSteps === this.stepCount;
	}

	/** Works out the next step from the piece of the song that has just been heard. */
	workOn(): void {
		const step = this.doneSteps;
		const end = Math.round((step / stepsPerSecond) * this.rate);
		this.transform.powers(this.samples, end - pieceSize, this.powers);
		for (let bar = 0; bar < barCount; bar++) {
			const strength = Math.sqrt(this.powers[bar]) / blackmanHarrisWindow[0];
			const wanted = Math.log(strength + 1) * (bar + 1);
			this.levels[bar] = followed(this.levels[bar], wanted);
			const level = Math.min(mostLevel, this.levels[bar]);
			this.kept[step * barCount + bar] = Math.round(level / smallestLevel);
		}
		this.doneSteps++;
		if (this.isDone) {
			this.samples = new Float32Array(0);
		}
	}

	/** Writes the level of every bar at a moment of the song. */
	read(seconds: number, result: Float32Array): void {
		const place = Math.min(Math.max(0, seconds * stepsPerSecond), this.stepCount - 1);
		const before = Math.floor(place);
		const after = Math.min(before + 1, this.stepCount - 1);
		for (let bar = 0; bar < barCount; bar++) {
			const from = this.kept[before * barCount + bar];
			const to = this.kept[after * barCount + bar];
			result[bar] = (from + (to - from) * (place - before)) * smallestLevel;
		}
	}
}

async function firstChannel(song: Uint8Array): Promise<Float32Array> {
	const context = new OfflineAudioContext(1, 1, sampleRate);
	// Decoding detaches the buffer it is given
	const audio = await context.decodeAudioData(song.slice().buffer);
	return audio.getChannelData(0);
}

function pause(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve));
}

/** Works in short pieces between which the page can answer. */
async function barsOf(song: Uint8Array, signal: AbortSignal): Promise<SongBars> {
	const bars = new SongBars(await firstChannel(song));
	while (!bars.isDone && !signal.aborted) {
		const until = performance.now() + workMilliseconds;
		while (!bars.isDone && performance.now() < until) {
			bars.workOn();
		}
		await pause();
	}
	return bars;
}

/** The levels of the bars for whatever song is being shown. */
export class MusicBars {
	private song: Uint8Array | undefined;
	private bars: SongBars | undefined;
	private work: AbortController | undefined;
	/** Done once the bars of the song are worked out. */
	loading: Promise<void> = Promise.resolve();
	private readonly levels = new Float32Array(barCount);

	/** `onready` is told once there is more to see. */
	constructor(private readonly onready: () => void) {}

	/** Does nothing for the song it already has. */
	use(song: Uint8Array | undefined): void {
		if (song === this.song) {
			return;
		}
		this.stop();
		this.song = song;
		if (song === undefined || song.length > largestSongBytes) {
			return;
		}
		const work = new AbortController();
		this.work = work;
		this.loading = barsOf(song, work.signal).then(
			(bars) => {
				if (work.signal.aborted) {
					return;
				}
				this.bars = bars;
				this.onready();
			},
			(failure: unknown) => console.warn('The bars cannot follow this song', failure)
		);
	}

	/** Those of an average song until there is one. */
	at(seconds: number): Float32Array {
		if (this.bars === undefined) {
			return restingLevels;
		}
		this.bars.read(seconds, this.levels);
		return this.levels;
	}

	stop(): void {
		this.work?.abort();
		this.work = undefined;
		this.bars = undefined;
		this.song = undefined;
	}
}
