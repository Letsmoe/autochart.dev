import { describe, expect, it } from 'vitest';
import { emptyBeatmap, type Beatmap } from '#lib/level/index.ts';
import { chartObjects, maxScoreOf, mirroredObjects } from '#lib/server/rankings/chartObjects.ts';
import { framesOver } from '#lib/preview/ghostFrames.ts';
import { mostAlike, signatureOf } from '#lib/server/rankings/movementLikeness.ts';
import { checkPlay } from '#lib/server/rankings/playChecks.ts';
import { recalculatedScore } from '#lib/server/rankings/recalculatedScore.ts';
import { readRecording, type Frame, type Recording } from '#lib/server/rankings/recording.ts';
import { recordedPlay, recordingFile, type PlayOptions } from '../support/recordedPlay';

function chart(beatmap: Partial<Beatmap>) {
	return {
		characteristic: 'Standard',
		name: 'Expert',
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: 'Expert.dat',
		unknown: {},
		beatmap: { ...emptyBeatmap(), ...beatmap }
	};
}

const notes = Array.from({ length: 100 }, (_, index) => ({
	beat: index,
	x: 1 + (index % 2),
	y: 0,
	color: index % 2,
	direction: 1,
	angleOffset: 0
}));
const objects = chartObjects(chart({ notes }), 120);
const head = { ticket: 'ticket', levelHash: 'hash', difficulty: 'Expert' };

function play(options: PlayOptions = {}): Recording {
	return recordedPlay(objects, head, options);
}

function check(recording: Recording) {
	const scored = recalculatedScore(objects, recording.events);
	return checkPlay(recording, scored, scored.score / maxScoreOf(objects));
}

describe('the highest score', () => {
	it('grows with the multiplier like in the game', () => {
		const scoreOf = (count: number) =>
			maxScoreOf(chartObjects(chart({ notes: notes.slice(0, count) }), 120));
		expect(scoreOf(1)).toBe(115);
		expect(scoreOf(5)).toBe(115 + 4 * 2 * 115);
		expect(scoreOf(13)).toBe(115 + 4 * 2 * 115 + 8 * 4 * 115);
		expect(scoreOf(14)).toBe(scoreOf(13) + 8 * 115);
	});

	it('knows what chains are worth and leaves out bombs', () => {
		const chain = {
			beat: 0,
			color: 0,
			x: 1,
			y: 0,
			direction: 1,
			tailBeat: 0.5,
			tailX: 1,
			tailY: 1,
			slices: 3,
			squish: 1
		};
		const found = chartObjects(
			chart({ notes: [notes[0]], chains: [chain], bombs: [{ beat: 2, x: 0, y: 0 }] }),
			120
		);
		expect(found.map(({ kind }) => kind)).toEqual(['note', 'link', 'link', 'bomb']);
		expect(maxScoreOf(found)).toBe(85 + 2 * 20 + 2 * 20);
	});
});

describe('the recording of a play', () => {
	it('comes back from its file as it was', () => {
		const recording = play({ missed: [3] });
		const read = readRecording(recordingFile(recording));
		expect(read.head).toEqual(recording.head);
		expect(read.frames).toHaveLength(recording.frames.length);
		expect(read.events[3].kind).toBe('miss');
		const [known, found] = [recording.frames[500], read.frames[500]];
		expect(found.seconds).toBeCloseTo(known.seconds, 3);
		found.sabers[1].position.forEach((value, axis) =>
			expect(value).toBeCloseTo(known.sabers[1].position[axis], 2)
		);
		const alike = found.sabers[1].rotation.reduce(
			(sum, part, axis) => sum + part * known.sabers[1].rotation[axis],
			0
		);
		expect(Math.abs(alike)).toBeGreaterThan(0.9999);
	});

	it('is refused when it is broken, cut off or lies about its length', () => {
		const file = recordingFile(play());
		const longer = { ...play(), head: { ...play().head, frameCount: 1_000_000 } };
		expect(() => readRecording(new Uint8Array())).toThrow('no recording');
		expect(() => readRecording(file.slice(0, -40))).toThrow('cannot be used');
		expect(() => readRecording(recordingFile(longer))).toThrow('length');
	});

	it('gives the score the game gives', () => {
		const perfect = play();
		for (const event of perfect.events) {
			Object.assign(event, { beforeRating: 1, afterRating: 1, cutDistance: 0 });
		}
		expect(recalculatedScore(objects, perfect.events)).toMatchObject({
			score: maxScoreOf(objects),
			missCount: 0,
			maxCombo: 100
		});
		const missed = recalculatedScore(objects, play({ missed: [50] }).events);
		expect(missed.missCount).toBe(1);
		expect(missed.maxCombo).toBe(50);
	});

	it('fits the mirrored level of left-handed players only', () => {
		const mirrored = mirroredObjects(objects);
		const { events } = recordedPlay(mirrored, head);
		expect(recalculatedScore(mirrored, events).score).toBeGreaterThan(0);
		expect(() => recalculatedScore(objects, events)).toThrow('does not have');
	});
});

describe('checks of a play', () => {
	it('accept an ordinary one without a flag', () => {
		expect(check(play()).flags).toEqual([]);
	});

	it('refuse notes that are left out, repeated or made up', () => {
		const { events } = play();
		expect(() => recalculatedScore(objects, events.slice(0, 80))).toThrow('missing');
		expect(() => recalculatedScore(objects, [...events, events[0]])).toThrow('does not have');
		const moved = [{ ...events[0], noteSeconds: 0.2 }, ...events.slice(1)];
		expect(() => recalculatedScore(objects, moved)).toThrow('does not have');
	});

	it('refuse cuts where no saber was', () => {
		const recording = play();
		for (const event of recording.events.slice(0, 30)) event.cutPoint = [2, 2, 1];
		expect(() => check(recording)).toThrow('do not fit the movement');
	});

	it('forgive a slip of the tracking', () => {
		const recording = play();
		recording.events[10].cutPoint = [2, 2, 1];
		expect(check(recording).flags).toEqual([]);
	});

	it('flag a play of which some cuts do not fit', () => {
		const recording = play();
		for (const event of recording.events.slice(0, 12)) event.cutPoint = [2, 2, 1];
		expect(check(recording).flags).toEqual(['oddCuts']);
	});

	it('refuse full swings of sabers that hardly move', () => {
		const recording = play();
		const [first] = recording.frames;
		for (const frame of recording.frames) frame.sabers = first.sabers;
		expect(() => check(recording)).toThrow('cannot have happened');
	});

	it('refuse cuts long before their note, and recordings with holes', () => {
		const early = play();
		early.events[10].seconds -= 1;
		expect(() => check(early)).toThrow('not there');
		const holed = play();
		holed.frames.splice(600, 300);
		expect(() => check(holed)).toThrow('missing');
	});

	it('flag what is too exact for a person', () => {
		const { flags } = check(play({ timingSpread: 0, cutDistance: 0.001, isHeadStill: true }));
		expect(flags).toEqual(expect.arrayContaining(['exactTiming', 'exactCuts', 'stillHead']));
	});

	it('recognise a movement whatever its head says', () => {
		const known = check(play());
		const renamed = check(play({ head: { ticket: 'other' } }));
		expect(renamed.movementHash).toBe(known.movementHash);
	});
});

describe('the most similar play', () => {
	const span = { start: 0, end: 49.5 };
	const { frames } = play();
	const original = { name: 'original', signature: signatureOf(frames, span) };

	function find(movement: Frame[], known = [original]) {
		return mostAlike(movement, span, known);
	}

	it('is found although it was moved to the side and delayed', () => {
		const moved = frames.map(({ seconds, head: ofHead, sabers }) => ({
			seconds: seconds + 0.1,
			head: ofHead,
			sabers: sabers.map(({ position: [x, y, z], rotation }) => ({
				position: [x + 0.3, y - 0.1, z],
				rotation
			})) as Frame['sabers']
		}));
		const found = find(moved);
		expect(found?.distance).toBeLessThan(0.01);
		expect(found).toMatchObject({ isMirrored: false, known: { name: 'original' } });
		expect(found?.seconds).toBeCloseTo(0.1);
		expect(found?.shift[0]).toBeCloseTo(-0.3, 2);
	});

	it('is found although it was mirrored, and lies on it once it is turned back', () => {
		const alignment = {
			seconds: 0,
			isMirrored: true,
			shift: [0, 0, 0] as [number, number, number]
		};
		const mirrored = framesOver(frames, alignment);
		const found = find(mirrored);
		expect(found?.isMirrored).toBe(true);
		expect(found?.distance).toBeLessThan(0.01);
		if (found === undefined) throw new Error('Nothing found');
		const laidOver = framesOver(frames, found);
		const [expected, seen] = [mirrored[700].sabers[0], laidOver[700].sabers[0]];
		seen.position.forEach((value, axis) => expect(value).toBeCloseTo(expected.position[axis], 1));
	});

	it('is the closest of several, and nothing without any', () => {
		const other = { name: 'other', signature: original.signature.map((value, at) => value + at) };
		expect(find(frames, [other, original])?.known.name).toBe('original');
		expect(find(frames, [])).toBeUndefined();
		expect(find(frames, [{ name: 'old', signature: [] }])).toBeUndefined();
	});
});
