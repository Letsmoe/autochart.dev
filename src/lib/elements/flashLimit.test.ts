import { describe, expect, it } from 'vitest';
import { plainMoment, showOf } from '../../../tests/support/elementMoments';
import { fieldAt, FlashLimit, luminance, redness } from './flashLimit';
import { matrixNumbers } from './matrices';
import { lightNumbers, ShowPlayer } from './showPlayer';

const framesPerSecond = 60;
const beatsPerSecond = 2;
/** Of a full light, which nobody takes for a flash. */
const leastChange = 0.0201;

/** On for a share of each run. `shift` moves the runs apart. */
function blinking(id: string, position: number[], perSecond: number, shift = 0, onShare = 0.5) {
	const run = beatsPerSecond / perSecond;
	const brightness = [
		[0, 1],
		[run * onShare, 1],
		[run * onShare, 0],
		[run, 0]
	];
	return {
		id,
		kind: 'box',
		position,
		cues: [{ beat: (shift - 1) * run, repeat: 100_000, brightness }]
	};
}

interface Frame {
	/** Of each light, by how much of what it wanted is shown. */
	shares: number[];
	/** What each light shows. */
	lights: number[];
	reds: number[];
	stage: number;
}

function framesOf(elements: object[], seconds = 6, more: object = {}): Frame[] {
	const player = new ShowPlayer(showOf(elements, more));
	const limit = new FlashLimit(player, Array(player.copies.length).fill(1));
	return Array.from({ length: seconds * framesPerSecond }, (_, frame) => {
		const now = frame / framesPerSecond;
		player.at(plainMoment(now * beatsPerSecond));
		limit.apply(player.stage.brightness(now * beatsPerSecond), now);
		const colors = player.copies.map((_, number) => {
			const isShown = Number(player.brightness[number] > 0);
			const light = player.lights.subarray(number * lightNumbers, number * lightNumbers + 3);
			return Array.from(light, (part) => part * limit.shares[number] * isShown);
		});
		return {
			shares: [...limit.shares],
			lights: colors.map(([red, green, blue]) => luminance(red, green, blue)),
			reds: colors.map(([red, green, blue]) => redness(red, green, blue)),
			stage: limit.stageBrightness
		};
	});
}

/** The most often a series of brightnesses rises by a tenth, after it fell by as much, within a second. */
function mostFlashes(values: number[]): number {
	const rises: number[] = [];
	let [low, high, isRising] = [values[0], values[0], true];
	values.forEach((value, frame) => {
		high = Math.max(high, value);
		low = Math.min(low, value);
		if (isRising && value < high - Math.max(leastChange, high * 0.101)) {
			[isRising, low] = [false, value];
		}
		if (!isRising && value > low + Math.max(leastChange, value * 0.101)) {
			[isRising, high] = [true, value];
			rises.push(frame);
		}
	});
	const within = (start: number) =>
		rises.filter((rise) => rise >= start && rise < start + framesPerSecond).length;
	return Math.max(0, ...rises.map(within));
}

const ahead = [0, 2, -5];

describe('the flash limit', () => {
	it('leaves light alone that flashes three times a second or less', () => {
		const frames = framesOf([blinking('a', ahead, 2.9)]);
		expect(frames.every(({ shares }) => shares[0] === 1)).toBe(true);
	});

	it('holds a light that flashes too quickly', () => {
		const lights = framesOf([blinking('a', ahead, 10)]).map((frame) => frame.lights[0]);
		expect(mostFlashes(lights)).toBe(3);
	});

	it('counts lights in one place together', () => {
		const near = [0, 0.25, 0.5, 0.75].map((shift, index) =>
			blinking(`n${index}`, [0.01 * index, 2, -5], 2.5, shift, 0.1)
		);
		const sums = framesOf(near).map(({ lights }) => lights.reduce((sum, light) => sum + light, 0));
		expect(mostFlashes(sums)).toBe(3);
	});

	it('lets lights in different places take turns, but not flash together', () => {
		const spread = (shiftOf: (index: number) => number) =>
			Array.from({ length: 40 }, (_, index) => {
				const angle = (index / 40) * 2 * Math.PI;
				const position = [9 * Math.sin(angle), 1.7 + 6 * ((index % 5) - 2), 9 * Math.cos(angle)];
				return blinking(`n${index}`, position, 2.8, shiftOf(index));
			});
		const isFree = (frames: Frame[]) =>
			frames.every(({ shares }) => shares.every((share) => share === 1));
		expect(isFree(framesOf(spread((index) => (index * 0.618) % 1)))).toBe(true);
		const together = spread((index) => (index % 4) * 0.25).map((light) => ({ ...light }));
		const sums = framesOf(together).map(({ lights }) =>
			lights.reduce((sum, light) => sum + light, 0)
		);
		expect(mostFlashes(sums)).toBeLessThanOrEqual(3);
	});

	it('also counts a red that comes and goes in light of the same brightness', () => {
		const color = [
			[0, '#363636'],
			[0.1, '#363636'],
			[0.1, '#ff0000'],
			[0.2, '#ff0000']
		];
		const element = { id: 'a', kind: 'box', position: ahead };
		const frames = framesOf([{ ...element, cues: [{ beat: 0, repeat: 1000, color }] }]);
		expect(mostFlashes(frames.map(({ reds }) => reds[0]))).toBeLessThanOrEqual(3);
		expect(mostFlashes(frames.map(({ lights }) => lights[0]))).toBeLessThanOrEqual(3);
	});

	it('shows at once what becomes darker, and in the end what was held back', () => {
		const [element] = [blinking('a', ahead, 10)];
		const cues = [
			{ ...element.cues[0], repeat: 20 },
			{ beat: 5, brightness: 1 }
		];
		const shares = framesOf([{ ...element, cues }], 5).map((frame) => frame.shares[0]);
		expect(shares.some((share) => share < 1)).toBe(true);
		expect(shares.at(-1)).toBe(1);
	});

	it('does not mind small changes', () => {
		const brightness = [
			[0, 1],
			[0.05, 0.95],
			[0.1, 1]
		];
		const element = { id: 'a', kind: 'box', position: ahead };
		const frames = framesOf([{ ...element, cues: [{ beat: 0, repeat: 1000, brightness }] }]);
		expect(frames.every(({ shares }) => shares[0] === 1)).toBe(true);
	});

	it('holds the stage as well', () => {
		const brightness = [
			[0, 1],
			[0.1, 1],
			[0.1, 0],
			[0.2, 0]
		];
		const stage = { cues: [{ beat: 0, repeat: 1000, brightness }] };
		const frames = framesOf([], 3, { stage });
		expect(mostFlashes(frames.map((frame) => frame.stage))).toBe(3);
	});

	it('leaves a still picture as it is', () => {
		const player = new ShowPlayer(showOf([blinking('a', ahead, 10)]));
		const limit = new FlashLimit(player, [1]);
		for (let frame = 0; frame < 120; frame++) {
			player.at(plainMoment(frame / 30));
			limit.apply(1, undefined);
			expect(limit.shares[0]).toBe(1);
		}
	});
});

describe('the fields of the view', () => {
	it('are 384, and each direction has one', () => {
		const seen = new Set<number>();
		for (let index = 0; index < 60_000; index++) {
			const y = 1 - (2 * (index + 0.5)) / 60_000;
			const angle = index * 2.399963;
			const across = Math.sqrt(1 - y * y);
			seen.add(fieldAt(across * Math.cos(angle), y, across * Math.sin(angle)));
		}
		expect(seen.size).toBe(384);
		expect(Math.max(...seen)).toBe(383);
	});

	it('are taken from where the thing is, not from its size', () => {
		const player = new ShowPlayer(showOf([{ id: 'a', kind: 'box', position: [3, 1.7, -3.1] }]));
		player.at(plainMoment(0));
		const [x, y, z] = player.matrices.subarray(matrixNumbers - 3);
		expect(fieldAt(x, y - 1.7, z)).toBe(fieldAt(3, 0, -3.1));
	});
});
