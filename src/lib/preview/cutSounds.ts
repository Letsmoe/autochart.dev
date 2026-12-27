/** Plays a sound for every cut. Sounds are started ahead of time on the audio clock to land on their notes. */
import { drawOwnCutSound, swishSeconds, type CutShape } from './ownCutSound';
import type { PackedCutSounds } from './stagePack/format';
import { hands, within, type Hand, type TimedNote } from './timeline';

export interface AudibleCut {
	seconds: number;
	hand: Hand;
	/** Set when the hand's cut before is so close that a long sound would blur the two. */
	isShort: boolean;
	volume: number;
}

interface Sound {
	buffer: AudioBuffer;
	/** From the start of the sound to its cut. */
	beatSeconds: number;
}

interface SoundSet {
	short: Sound[];
	long: Sound[];
}

const sameMomentSeconds = 0.001;
const shortGapSeconds = 0.2;
const pairVolume = 0.75;
const lookaheadSeconds = 0.3;
/** A larger step of the shown moment is a jump in the song. */
const jumpSeconds = 0.25;
const handPan: Record<Hand, number> = { left: -0.3, right: 0.3 };

const ownShapes = { short: { seconds: 0.35, fading: 11 }, long: { seconds: 0.7, fading: 5.5 } };
const ownPitches = [0.94, 1, 1.05, 1.1];

function cutsOfHand(notes: readonly TimedNote[], hand: Hand): AudibleCut[] {
	const cuts: AudibleCut[] = [];
	for (const { seconds } of notes.filter((timed) => timed.hand === hand)) {
		const latest = cuts[cuts.length - 1];
		let gap = Infinity;
		if (latest !== undefined) {
			gap = seconds - latest.seconds;
		}
		if (gap > sameMomentSeconds) {
			cuts.push({ seconds, hand, isShort: gap < shortGapSeconds, volume: 1 });
		}
	}
	return cuts;
}

/** One cut per hand and moment, however many notes the hand cuts at once. */
export function audibleCuts(notes: readonly TimedNote[]): AudibleCut[] {
	const cuts = hands.flatMap((hand) => cutsOfHand(notes, hand));
	cuts.sort((first, second) => first.seconds - second.seconds);
	for (let index = 1; index < cuts.length; index++) {
		if (cuts[index].seconds - cuts[index - 1].seconds <= sameMomentSeconds) {
			cuts[index - 1].volume = pairVolume;
			cuts[index].volume = pairVolume;
		}
	}
	return cuts;
}

/** Where a sound first reaches half of its loudest moment, in seconds. */
export function loudMoment(samples: Float32Array, sampleRate: number): number {
	const peak = samples.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
	const index = samples.findIndex((sample) => Math.abs(sample) >= peak / 2);
	return Math.max(0, index) / sampleRate;
}

function ownSounds(
	context: BaseAudioContext,
	{ seconds, fading }: Pick<CutShape, 'seconds' | 'fading'>
): Sound[] {
	return ownPitches.map((pitch) => {
		const samples = drawOwnCutSound(context.sampleRate, { seconds, fading, pitch });
		const buffer = context.createBuffer(1, samples.length, context.sampleRate);
		buffer.copyToChannel(samples, 0);
		return { buffer, beatSeconds: swishSeconds };
	});
}

function ownSoundSet(context: BaseAudioContext): SoundSet {
	return {
		short: ownSounds(context, ownShapes.short),
		long: ownSounds(context, ownShapes.long)
	};
}

async function decodedSound(
	context: BaseAudioContext,
	file: Uint8Array,
	beatSeconds: number | undefined
): Promise<Sound> {
	const buffer = await context.decodeAudioData(new Uint8Array(file).buffer);
	if (beatSeconds !== undefined) {
		return { buffer, beatSeconds };
	}
	return { buffer, beatSeconds: loudMoment(buffer.getChannelData(0), buffer.sampleRate) };
}

export async function decodedCutSounds(
	context: BaseAudioContext,
	{ short, long, beatSeconds }: PackedCutSounds
): Promise<SoundSet> {
	const decodeAll = (files: Uint8Array[]) =>
		Promise.all(files.map((file) => decodedSound(context, file, beatSeconds)));
	const [shortSounds, longSounds] = await Promise.all([decodeAll(short), decodeAll(long)]);
	return { short: shortSounds, long: longSounds };
}

export class CutSoundPlayer {
	private context: AudioContext | undefined;
	private output: GainNode | undefined;
	private sounds: SoundSet | undefined;
	private playing = new Set<AudioBufferSourceNode>();
	private latest: Sound | undefined;
	private shownSeconds = 0;
	private plannedUntil = 0;
	private speed = 1;

	/** Browsers only allow sound after the visitor did something, so this waits for the first play. */
	private open(): AudioContext {
		if (this.context === undefined) {
			this.context = new AudioContext({ latencyHint: 'interactive' });
			this.output = this.context.createGain();
			this.output.connect(this.context.destination);
			this.sounds = ownSoundSet(this.context);
		}
		return this.context;
	}

	/** Plays the visitor's sounds, or the site's own without any. */
	async use(packed: PackedCutSounds | undefined): Promise<void> {
		const context = this.open();
		if (packed === undefined) {
			this.sounds = ownSoundSet(context);
			return;
		}
		this.sounds = await decodedCutSounds(context, packed);
	}

	/** Called for every shown moment while the song plays. */
	follow(cuts: readonly AudibleCut[], seconds: number, speed: number, volume: number): void {
		const context = this.open();
		void context.resume();
		this.output?.gain.setTargetAtTime(volume, context.currentTime, 0.01);
		const step = seconds - this.shownSeconds;
		if (step < 0 || step > jumpSeconds || speed !== this.speed) {
			this.stop();
			this.plannedUntil = seconds;
		}
		this.shownSeconds = seconds;
		this.speed = speed;
		const until = seconds + lookaheadSeconds * speed;
		for (const cut of within(cuts, this.plannedUntil, until)) {
			this.plan(cut, context.currentTime + (cut.seconds - seconds) / speed);
		}
		this.plannedUntil = Math.max(this.plannedUntil, until);
	}

	/** Silences what is planned; the next moment starts afresh. */
	stop(): void {
		this.playing.forEach((source) => source.stop());
		this.playing.clear();
		this.shownSeconds = Infinity;
	}

	dispose(): void {
		this.stop();
		void this.context?.close();
	}

	private plan(cut: AudibleCut, cutTime: number): void {
		const { context, output, sounds } = this;
		if (context === undefined || output === undefined || sounds === undefined) {
			return;
		}
		const source = context.createBufferSource();
		const { buffer, beatSeconds } = this.pick(sounds, cut.isShort);
		source.buffer = buffer;
		const gain = context.createGain();
		gain.gain.value = cut.volume;
		const pan = new StereoPannerNode(context, { pan: handPan[cut.hand] });
		source.connect(gain).connect(pan).connect(output);
		source.onended = () => this.playing.delete(source);
		this.playing.add(source);
		const start = cutTime - beatSeconds - context.outputLatency;
		const late = Math.max(0, context.currentTime - start);
		source.start(start + late, late);
	}

	/** Never the same sound twice in a row. */
	private pick(sounds: SoundSet, isShort: boolean): Sound {
		let choices = sounds.long;
		if (isShort) {
			choices = sounds.short;
		}
		const others = choices.filter((sound) => sound !== this.latest);
		if (others.length > 0) {
			choices = others;
		}
		this.latest = choices[Math.floor(Math.random() * choices.length)];
		return this.latest;
	}
}
