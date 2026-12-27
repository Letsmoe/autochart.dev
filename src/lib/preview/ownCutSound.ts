/**
 * The site's own cut sound, calculated from scratch: a swish that rises into the cut, then a deep hit
 * under a slice that gets duller as it fades, in a small room.
 */

/** From the start of the sound to its cut. */
export const swishSeconds = 0.06;

export interface CutShape {
	seconds: number;
	/** How fast the hit fades: its level falls to a third in one part of a second by this number. */
	fading: number;
	/** Around 1; makes the variants differ. */
	pitch: number;
}

const loudestSample = 0.9;
const attackSeconds = 0.003;
const fadeOutSeconds = 0.04;
/** Quiet tones that do not fit together, as of a struck blade. */
const bladeTones = [
	{ hertz: 420, level: 0.09 },
	{ hertz: 673, level: 0.06 },
	{ hertz: 1130, level: 0.035 }
];
const roomEchoes = [
	{ seconds: 0.023, level: 0.24 },
	{ seconds: 0.037, level: 0.2 },
	{ seconds: 0.059, level: 0.15 }
];

/** Lets through what is below a frequency, which may change from sample to sample. */
class LowPass {
	private value = 0;

	constructor(private sampleRate: number) {}

	next(sample: number, hertz: number): number {
		this.value += (sample - this.value) * (1 - Math.exp((-2 * Math.PI * hertz) / this.sampleRate));
		return this.value;
	}
}

/** Falls from about 190 to 58 Hz. Bending its peaks adds overtones that small speakers can play. */
function hit(seconds: number, { fading, pitch }: CutShape): number {
	const turns = 58 * seconds + (132 * (1 - Math.exp(-seconds * 24))) / 24;
	const level = Math.min(1, seconds / attackSeconds) * Math.exp(-seconds * fading);
	return Math.tanh(2.4 * level * Math.sin(2 * Math.PI * turns * pitch));
}

function blade(seconds: number, { fading, pitch }: CutShape): number {
	const tones = bladeTones.map(
		({ hertz, level }) => level * Math.sin(2 * Math.PI * hertz * pitch * seconds)
	);
	return tones.reduce((sum, tone) => sum + tone, 0) * Math.exp(-seconds * fading * 1.6);
}

function dryCut(length: number, sampleRate: number, shape: CutShape): Float32Array {
	const [bright, dull, rumble, deepRumble] = Array.from(
		{ length: 4 },
		() => new LowPass(sampleRate)
	);
	return Float32Array.from({ length }, (_, index) => {
		const noise = Math.random() * 2 - 1;
		const sinceCut = index / sampleRate - swishSeconds;
		if (sinceCut < 0) {
			const nearness = 1 + sinceCut / swishSeconds;
			const air = bright.next(noise, 800 + 4200 * nearness);
			return (air - dull.next(air, 500)) * 0.35 * nearness ** 2.5;
		}
		const air = bright.next(noise, 1500 + 9000 * Math.exp(-sinceCut * 14));
		const slice = (air - dull.next(air, 700)) * 1.15 * Math.exp(-sinceCut * shape.fading * 1.5);
		const deep = deepRumble.next(rumble.next(noise, 170), 170);
		const body = hit(sinceCut, shape) * 0.8 + deep * 2.6 * Math.exp(-sinceCut * shape.fading);
		return body + slice + blade(sinceCut, shape);
	});
}

function withRoom(dry: Float32Array, sampleRate: number): Float32Array {
	const wet = dry.slice();
	const walls = new LowPass(sampleRate);
	for (let index = 0; index < wet.length; index++) {
		const echoes = roomEchoes.reduce((sum, { seconds, level }) => {
			const earlier = index - Math.round(seconds * sampleRate);
			if (earlier < 0) {
				return sum;
			}
			return sum + wet[earlier] * level;
		}, 0);
		wet[index] += walls.next(echoes, 1400);
	}
	return wet;
}

/** One channel, at most `loudestSample` loud and silent at its end. */
export function drawOwnCutSound(sampleRate: number, shape: CutShape): Float32Array<ArrayBuffer> {
	const length = Math.round((swishSeconds + shape.seconds) * sampleRate);
	const sound = withRoom(dryCut(length, sampleRate, shape), sampleRate);
	const peak = sound.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
	return Float32Array.from(sound, (sample, index) => {
		const secondsLeft = (length - 1 - index) / sampleRate;
		return (sample / peak) * loudestSample * Math.min(1, secondsLeft / fadeOutSeconds);
	});
}
