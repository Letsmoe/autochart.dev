import { describe, expect, it } from 'vitest';
import {
	emptyBeatmap,
	environmentOf,
	laneRotationAt,
	type Beatmap,
	type Difficulty,
	type Level
} from '#lib/level/index.ts';
import { addDifficulty, hasLights, missingNames, takeOver } from './difficulties';
import { withStage } from './stageChoice';
import { retime } from './tempoGrid';

const note = (beat: number) => ({ beat, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 });
const light = (beat: number) => ({ beat, type: 0, value: 1, floatValue: 1 });
const turn = (beat: number, degrees: number) => ({ beat, late: 0, degrees });
const info = {
	beatsPerMinute: 120,
	environmentName: 'DefaultEnvironment',
	allDirectionsEnvironmentName: 'GlassDesertEnvironment',
	environmentNames: [],
	colorSchemes: [],
	unknown: {}
};

/** With one difficulty. */
function levelOf(characteristic: string, beatmap: Partial<Beatmap>): Level {
	const empty = { ...info, unknown: {} } as unknown as Level['info'];
	const level = addDifficulty(
		{ info: empty, difficulties: [], files: new Map() },
		'Expert',
		undefined,
		characteristic
	);
	const [difficulty] = level.difficulties;
	const filled = { ...difficulty, beatmap: { ...emptyBeatmap(), ...beatmap } };
	return { ...level, difficulties: [filled] };
}

function find(level: Level, characteristic: string): Difficulty {
	const found = level.difficulties.find((other) => other.characteristic === characteristic);
	if (found === undefined) throw new Error(`There is no ${characteristic}.`);
	return found;
}

function sidesOf({ notes, rotationEvents }: Beatmap): number[] {
	return notes.map(({ beat }) => laneRotationAt(rotationEvents, beat));
}

describe('difficulties that turn the player', () => {
	it('stand beside Standard, in a stage of their own', () => {
		const level = levelOf('Standard', { notes: [note(1)], basicEvents: [light(1)] });
		const result = addDifficulty(level, 'Expert', level.difficulties[0], '360Degree');
		const [standard, turning] = [find(result, 'Standard'), find(result, '360Degree')];
		expect(standard).toEqual(level.difficulties[0]);
		expect(environmentOf(result.info, standard)).toBe('DefaultEnvironment');
		expect(environmentOf(result.info, turning)).toBe('GlassDesertEnvironment');
		expect(turning.beatmap.notes).toHaveLength(1);
		expect(hasLights(turning)).toBe(true);
		expect(missingNames(result, '360Degree')).not.toContain('Expert');
		expect(missingNames(result, '90Degree')).toContain('Expert');
	});

	it('keep their turns when copied, as far as the other kind allows', () => {
		const turning = { notes: [note(1), note(2)], rotationEvents: [turn(1, 30), turn(2, 60)] };
		const level = levelOf('360Degree', turning);
		const [source] = level.difficulties;
		const copyAs = (characteristic: string) => {
			const result = addDifficulty(level, 'Hard', source, characteristic);
			return result.difficulties.find(({ name }) => name === 'Hard') as Difficulty;
		};
		expect(sidesOf(copyAs('360Degree').beatmap)).toEqual([30, 90]);
		expect(sidesOf(copyAs('90Degree').beatmap)).toEqual([30, 45]);
		expect(copyAs('Standard').beatmap.rotationEvents).toEqual([]);
	});

	it('keep their turns when something is generated again', () => {
		const level = levelOf('360Degree', { notes: [note(1)], rotationEvents: [turn(1, 30)] });
		const [target] = level.difficulties;
		const source = levelOf('Standard', { notes: [note(3)] });
		const taken = { source, sourceDifficulty: source.difficulties[0], part: 'everything' as const };
		const { beatmap } = takeOver(level, target, taken).difficulties[0];
		expect(sidesOf(beatmap)).toEqual([30]);
		expect(beatmap.notes[0].beat).toBe(3);
	});

	it('have turns that stay with their notes on another beat grid', () => {
		const level = levelOf('360Degree', { notes: [note(4)], rotationEvents: [turn(4, 30)] });
		const grid = { beatsPerMinute: 173, firstBeatSeconds: 0.21 };
		const { beatmap } = retime(level, grid).difficulties[0];
		expect(beatmap.notes[0].beat).not.toBe(4);
		expect(sidesOf(beatmap)).toEqual([30]);
	});

	it('keep their stage when the other difficulties get another one', () => {
		const standard = levelOf('Standard', {});
		const both = addDifficulty(standard, 'Expert', undefined, '360Degree');
		const stagesOf = (level: Level) =>
			['Standard', '360Degree'].map((kind) => environmentOf(level.info, find(level, kind)));
		const usual = withStage(both, 'WeaveEnvironment', find(both, 'Standard'));
		expect(stagesOf(usual)).toEqual(['WeaveEnvironment', 'GlassDesertEnvironment']);
		const turning = withStage(usual, 'BillieEnvironment', find(usual, '360Degree'));
		expect(stagesOf(turning)).toEqual(['WeaveEnvironment', 'BillieEnvironment']);
	});
});
