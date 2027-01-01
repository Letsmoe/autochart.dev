import { describe, expect, it } from 'vitest';
import { addDifficulty } from '#lib/editor/difficulties.ts';
import { lanesOf, withLanes } from '#lib/editor/laneEditing.ts';
import { insert } from '#lib/editor/operations.ts';
import type { Beatmap, Level } from '#lib/level/index.ts';
import {
	applyOperations,
	changeBetween,
	packLevel,
	shareLevel,
	unpackLevel,
	type SharedLevel
} from './sharedLevel';

const note = (beat: number) => ({ beat, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 });

function withBeatmap(level: Level, change: (beatmap: Beatmap) => Beatmap): Level {
	const [difficulty] = level.difficulties;
	return { ...level, difficulties: [{ ...difficulty, beatmap: change(difficulty.beatmap) }] };
}

function sampleLevel(): Level {
	const info = { beatsPerMinute: 120, environmentNames: [], environmentName: 'A', unknown: {} };
	const empty = { info, difficulties: [], files: new Map() } as unknown as Level;
	const level = addDifficulty(empty, 'Expert', undefined, '360Degree');
	return withBeatmap(level, (beatmap) => insert(beatmap, 'notes', [1, 2, 3, 4].map(note)).beatmap);
}

function turned({ level }: SharedLevel, beat: number, rotation: number): Level {
	return withBeatmap(level, (beatmap) => withLanes(beatmap, [{ beat, rotation }]));
}

function sidesOf({ level }: SharedLevel): number[] {
	const { beatmap } = level.difficulties[0];
	return lanesOf(beatmap, beatmap.notes).map(({ rotation }) => rotation);
}

describe('turns in a shared level', () => {
	it('of two people at once both count', () => {
		const shared = shareLevel(sampleLevel());
		const first = changeBetween(shared, turned(shared, 2, 30));
		const second = changeBetween(shared, turned(shared, 3, -15));
		const result = applyOperations(applyOperations(shared, first.operations), second.operations);
		expect(sidesOf(result)).toEqual([0, 30, -15, 0]);
	});

	it('are kept in the database', () => {
		const shared = shareLevel(sampleLevel());
		const { shared: changed } = changeBetween(shared, turned(shared, 2, 30));
		const packed: unknown = JSON.parse(JSON.stringify(packLevel(changed)));
		expect(sidesOf(unpackLevel(packed))).toEqual([0, 30, 0, 0]);
	});

	it('are found in levels stored before the site knew them, with the same ids for everybody', () => {
		const packed = JSON.parse(JSON.stringify(packLevel(shareLevel(sampleLevel())))) as {
			difficulties: [string, unknown, { beatmap: Record<string, unknown> }][];
		};
		const { beatmap } = packed.difficulties[0][2];
		delete beatmap.rotationEvents;
		beatmap.unknown = { rotationEvents: [{ b: 2, e: 0, r: 45 }] };
		const [one, other] = [unpackLevel(packed), unpackLevel(packed)];
		expect(sidesOf(one)).toEqual([0, 45, 45, 45]);
		const { operations } = changeBetween(one, turned(one, 3, 0));
		expect(sidesOf(applyOperations(other, operations))).toEqual([0, 45, 0, 45]);
	});
});

describe('a shared level from before there were jump speed changes', () => {
	it('can get some', () => {
		const packed = JSON.parse(JSON.stringify(packLevel(shareLevel(sampleLevel())))) as {
			difficulties: [string, unknown, { beatmap: Record<string, unknown> }][];
		};
		delete packed.difficulties[0][2].beatmap.jumpSpeedEvents;
		const shared = unpackLevel(packed);
		expect(shared.level.difficulties[0].beatmap.jumpSpeedEvents).toEqual([]);
		const event = { beat: 2, change: 3, easing: -1, usePrevious: 0 };
		const faster = withBeatmap(
			shared.level,
			(beatmap) => insert(beatmap, 'jumpSpeedEvents', [event]).beatmap
		);
		const { operations } = changeBetween(shared, faster);
		const result = applyOperations(unpackLevel(packed), operations);
		expect(result.level.difficulties[0].beatmap.jumpSpeedEvents).toEqual([event]);
	});
});
