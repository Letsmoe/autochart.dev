import { describe, expect, it } from 'vitest';
import { emptyBeatmap, environmentOf, type Difficulty, type Level } from '#lib/level/index.ts';
import { addTurnedVersion, turnableDifficulty } from './turnedVersion';

function difficulty(name: string, characteristic = 'Standard', beats = [2, 4]): Difficulty {
	const notes = beats.map((beat) => ({ beat, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 }));
	return {
		characteristic,
		name,
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: '',
		unknown: {},
		beatmap: { ...emptyBeatmap(), notes }
	};
}

function levelOf(...difficulties: Difficulty[]): Level {
	const info = {
		beatsPerMinute: 120,
		environmentName: 'NiceEnvironment',
		allDirectionsEnvironmentName: 'GlassDesertEnvironment',
		environmentNames: []
	} as unknown as Level['info'];
	return { info, difficulties, files: new Map() };
}

const turns = [{ beat: 4, late: 0, degrees: 30 }];

describe('a version that turns the player', () => {
	it('keeps the notes and adds the turns, in a stage for all directions', () => {
		const source = difficulty('Expert');
		const level = addTurnedVersion(levelOf(source), source, '360Degree', turns);
		const turned = level.difficulties.find((other) => other !== source) as Difficulty;
		expect(level.difficulties).toContain(source);
		expect([turned.characteristic, turned.name]).toEqual(['360Degree', 'Expert']);
		expect(turned.beatmap.notes).toEqual(source.beatmap.notes);
		expect(turned.beatmap.rotationEvents).toEqual(turns);
		expect(environmentOf(level.info, turned)).toBe('GlassDesertEnvironment');
	});

	it('leaves a level alone that has the version already', () => {
		const source = difficulty('Expert');
		const level = levelOf(source, difficulty('Expert', '90Degree'));
		expect(addTurnedVersion(level, source, '90Degree', turns)).toBe(level);
	});

	it('is made from the Standard difficulty of the same name, or from the hardest', () => {
		const [hard, expert] = [difficulty('Hard'), difficulty('Expert')];
		const turned = difficulty('Hard', '360Degree');
		const level = levelOf(hard, expert, turned);
		expect(turnableDifficulty(level, turned)).toBe(hard);
		expect(turnableDifficulty(level, difficulty('Easy', '360Degree'))).toBe(expert);
	});

	it('needs a Standard difficulty with notes', () => {
		const other = difficulty('Expert', 'OneSaber');
		expect(turnableDifficulty(levelOf(other), other)).toBeUndefined();
		const empty = difficulty('Expert', 'Standard', []);
		expect(turnableDifficulty(levelOf(empty), empty)).toBeUndefined();
	});
});
