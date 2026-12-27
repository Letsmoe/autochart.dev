import { describe, expect, it } from 'vitest';
import {
	emptyBeatmap,
	handmadeShare,
	seedOf,
	TempoMap,
	type Beatmap,
	type Difficulty,
	type Level
} from '#lib/level/index.ts';
import {
	addDifficulty,
	addGeneratedDifficulties,
	emptied,
	takeOver,
	withSeed
} from './difficulties';
import { History } from './history';

function difficulty(name: string, beatmap: Partial<Beatmap>): Difficulty {
	return {
		characteristic: 'Standard',
		name,
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: '',
		unknown: {},
		beatmap: { ...emptyBeatmap(), ...beatmap }
	};
}

function levelOf(beatsPerMinute: number, difficulties: Difficulty[]): Level {
	return {
		info: {
			songName: 'Test',
			songSubName: '',
			songAuthorName: '',
			levelAuthorName: '',
			beatsPerMinute,
			previewStartTime: 0,
			previewDuration: 10,
			songFileName: 'song.egg',
			coverFileName: 'cover.png',
			environmentName: 'DefaultEnvironment',
			allDirectionsEnvironmentName: 'GlassDesertEnvironment',
			environmentNames: [],
			colorSchemes: [],
			songTimeOffset: 0,
			shuffle: 0,
			shufflePeriod: 0.5,
			unknown: {}
		},
		difficulties,
		files: new Map()
	};
}

const note = (beat: number) => ({ beat, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 });
const light = (beat: number) => ({ beat, type: 0, value: 1, floatValue: 1 });
/** A quarter of a second before the grid's first beat, then 120 a minute. */
const ownGrid = [
	{ beat: 0, beatsPerMinute: 240 },
	{ beat: 1, beatsPerMinute: 120 }
];

const edited = difficulty('Expert', { bpmEvents: ownGrid, notes: [note(3)] });
/** Counts beats twice as fast as the edited level. */
const source = levelOf(240, [
	difficulty('Easy', { notes: [note(9)], basicEvents: [light(9)] }),
	difficulty('Hard', { notes: [note(5)], basicEvents: [light(5)] })
]);
const generated = { source, names: ['Easy', 'Hard'], seed: 7 };

describe('adding generated difficulties', () => {
	it('puts them on the beats of the level and keeps what there is', () => {
		const level = levelOf(120, [edited]);
		const result = addGeneratedDifficulties(level, generated, edited);
		expect(result.difficulties.map((other) => other.name)).toEqual(['Easy', 'Hard', 'Expert']);
		expect(result.difficulties[2]).toBe(edited);
		const [easy] = result.difficulties;
		expect(easy.beatmap.bpmEvents).toBe(ownGrid);
		const before = new TempoMap(240);
		const after = new TempoMap(120, ownGrid);
		expect(after.seconds(easy.beatmap.notes[0].beat)).toBeCloseTo(before.seconds(9), 3);
		expect(after.seconds(easy.beatmap.basicEvents[0].beat)).toBeCloseTo(before.seconds(9), 3);
		expect(seedOf(result)).toBe(7);
	});

	it('gives them the lights the level has', () => {
		const lit = difficulty('Expert', { basicEvents: [light(2)] });
		const result = addGeneratedDifficulties(levelOf(120, [lit]), generated, lit);
		expect(result.difficulties[0].beatmap.basicEvents).toEqual(lit.beatmap.basicEvents);
		expect(result.difficulties[0].beatmap.notes).toHaveLength(1);
	});

	it('leaves a difficulty added meanwhile and a seed the level has', () => {
		const own = difficulty('Easy', { notes: [note(1)] });
		const level = withSeed(levelOf(120, [own, edited]), 3);
		const result = addGeneratedDifficulties(level, generated, edited);
		expect(result.difficulties[0]).toBe(own);
		expect(result.difficulties.map((other) => other.name)).toEqual(['Easy', 'Hard', 'Expert']);
		expect(seedOf(result)).toBe(3);
		expect(addGeneratedDifficulties(result, generated, edited)).toBe(result);
	});

	it('knows them from what a person made', () => {
		const level = levelOf(120, [edited]);
		const result = addGeneratedDifficulties(level, generated, edited);
		expect(handmadeShare(result)).toBeCloseTo(1 / 3);
		expect(handmadeShare(addDifficulty(result, 'Normal'))).toBeCloseTo(1 / 3);
	});

	it('is one step of undo', () => {
		const level = levelOf(120, [edited]);
		const history = new History(level);
		history.push(addGeneratedDifficulties(level, generated, edited));
		expect(history.undo()).toBe(level);
	});
});

describe('having a span written', () => {
	it('counts only what stands outside of it as made by a person', () => {
		const own = difficulty('Expert', { notes: [note(0), note(2), note(8)] });
		const sourceDifficulty = difficulty('Expert', { notes: [note(7), note(8), note(9)] });
		const result = takeOver(levelOf(120, [own]), own, {
			source: levelOf(120, [sourceDifficulty]),
			sourceDifficulty,
			part: 'notes',
			span: { firstSeconds: 3, endSeconds: Infinity }
		});
		expect(result.difficulties[0].beatmap.notes).toHaveLength(5);
		expect(handmadeShare(result)).toBeCloseTo(2 / 5);
	});

	it('leaves nothing of the generator in an emptied level', () => {
		const level = emptied(withSeed(levelOf(120, [edited]), 3));
		expect(seedOf(level)).toBeUndefined();
		expect(level.difficulties[0].beatmap.notes).toEqual([]);
		expect(level.difficulties[0].beatmap.bpmEvents).toBe(ownGrid);
		expect(handmadeShare(level)).toBe(1);
	});
});
