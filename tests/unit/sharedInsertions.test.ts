/** Saved patterns and stages in a level that several people edit. */
import { describe, expect, it } from 'vitest';
import { showOf } from '#lib/elements/showFiles.ts';
import { withSavedStage, type UsedStage } from '#lib/editor/stageUse.ts';
import { readLevel, type Level } from '#lib/level/index.ts';
import { contentOf, insertPattern } from '#lib/patterns/clipping.ts';
import { SharedHistory } from '#lib/sharing/history.ts';
import {
	applyOperations,
	changeBetween,
	shareLevel,
	type SharedLevel
} from '#lib/sharing/sharedLevel.ts';
import { createLevelUpload } from '../support/levelFixture';

const stage: UsedStage = {
	id: 'abcdefgh12345678',
	content: {
		environmentName: 'DefaultEnvironment',
		colors: {
			saberLeft: '#ff0000',
			saberRight: '#0000ff',
			environmentLeft: '#00ff00',
			environmentRight: '#00ffff',
			boostLeft: '#ffff00',
			boostRight: '#ff00ff',
			obstacle: '#ffffff'
		},
		show: { elements: [{ id: 'box', kind: 'box' }], groups: [], paths: {}, stage: [] }
	}
};

/** Makes the change on one side, sends it to the other one and takes it back again. */
function shareAndUndo(change: (level: Level) => Level, start: SharedLevel) {
	const history = new SharedHistory();
	const { operations, shared } = changeBetween(start, change(start.level));
	history.push(operations, '');
	const received = applyOperations(start, operations);
	const undone = applyOperations(shared, history.undo(shared));
	return { received: received.level, undone: undone.level };
}

async function sharedUpload(): Promise<SharedLevel> {
	return shareLevel(await readLevel(createLevelUpload({ noteCount: 8 })));
}

describe('what is put into a shared level', () => {
	it('reaches the others and is taken back: a pattern', async () => {
		const start = await sharedUpload();
		const { beatmap } = start.level.difficulties[0];
		const content = contentOf(beatmap, start.level.info.beatsPerMinute, new Set(beatmap.notes));
		if (content === undefined) {
			throw new Error('The level has no notes');
		}
		const insert = (level: Level) => {
			const edit = insertPattern(
				level.difficulties[0].beatmap,
				level.info.beatsPerMinute,
				content,
				100
			);
			const [first, ...rest] = level.difficulties;
			return { ...level, difficulties: [{ ...first, beatmap: edit.beatmap }, ...rest] };
		};
		const { received, undone } = shareAndUndo(insert, start);
		expect(received.difficulties[0].beatmap.notes).toHaveLength(2 * beatmap.notes.length);
		expect(undone.difficulties[0].beatmap.notes).toHaveLength(beatmap.notes.length);
	});

	it('reaches the others and is taken back: a saved stage', async () => {
		const start = await sharedUpload();
		const before = start.level.info.environmentName;
		const replace = (level: Level) => withSavedStage(level, stage, 'replace');
		const { received, undone } = shareAndUndo(replace, start);
		expect(received.info.environmentName).toBe('DefaultEnvironment');
		expect(showOf(received.difficulties[0]).elements).toHaveLength(1);
		expect(undone.info.environmentName).toBe(before);
		expect(showOf(undone.difficulties[0]).elements).toHaveLength(0);
	});
});
