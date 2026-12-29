import { describe, expect, it } from 'vitest';
import { insert } from '#lib/editor/operations.ts';
import { LevelError, readLevel, type Level } from '#lib/level/index.ts';
import type { Operation } from '#lib/sharing/operations.ts';
import {
	applyOperations,
	changeBetween,
	shareLevel,
	type SharedLevel
} from '#lib/sharing/sharedLevel.ts';
import { createLevelUpload } from '../../../../tests/support/levelFixture';
import { assertImpersonal, checkChange } from './changeChecks';

const placed = { beat: 9.5, x: 1, y: 1, color: 0, direction: 1, angleOffset: 0 };

async function sharedSample(): Promise<SharedLevel> {
	return shareLevel(await readLevel(createLevelUpload({})));
}

function withNotes(level: Level, count: number): Level {
	const [difficulty] = level.difficulties;
	const notes = Array.from({ length: count }, (_, index) => ({ ...placed, beat: 30 + index / 8 }));
	const { beatmap } = insert(difficulty.beatmap, 'notes', notes);
	return { ...level, difficulties: [{ ...difficulty, beatmap }] };
}

/** As the server does it with what a browser sent. */
function submit(before: SharedLevel, operations: Operation[]): SharedLevel {
	assertImpersonal(operations);
	const after = applyOperations(before, operations);
	checkChange(before, after);
	return after;
}

function setInfo(name: string, to: unknown): Operation[] {
	return [{ kind: 'set', path: ['info', name], to }];
}

describe('a change that arrives at the server', () => {
	it('is taken if the editor could have made it, also a large one', async () => {
		const before = await sharedSample();
		const { operations } = changeBetween(before, withNotes(before.level, 5000));
		const { level } = submit(before, JSON.parse(JSON.stringify(operations)) as Operation[]);
		expect(level.difficulties[0].beatmap.notes).toHaveLength(5040);
	});

	it('is refused if a note is none', async () => {
		const before = await sharedSample();
		const { operations } = changeBetween(before, withNotes(before.level, 1));
		const [add] = operations as Extract<Operation, { kind: 'add' }>[];
		for (const wrong of [{ beat: 'soon' }, { x: null }, { script: '<b>' }]) {
			const content = { ...(add.content as object), ...wrong };
			expect(() => submit(before, [{ ...add, content }])).toThrow(LevelError);
		}
	});

	it('is refused if it breaks the song settings', async () => {
		const before = await sharedSample();
		const changes: Operation[][] = [
			setInfo('beatsPerMinute', -1),
			setInfo('songName', 5),
			setInfo('songName', 'x'.repeat(5000)),
			setInfo('madeUp', true),
			[{ kind: 'set', path: ['cover'], to: 'PHNjcmlwdD4=' }]
		];
		for (const operations of changes) {
			expect(() => submit(before, operations)).toThrow(LevelError);
		}
		expect(submit(before, setInfo('songName', 'New name')).level.info.songName).toBe('New name');
	});

	it('cannot reach into the objects of the program', async () => {
		const before = await sharedSample();
		const path = ['info', '__proto__', 'polluted'];
		expect(() => submit(before, [{ kind: 'set', path, to: 1 }])).toThrow(LevelError);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});
});
