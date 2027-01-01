import { describe, expect, it } from 'vitest';
import { hotkeyPattern } from '#lib/shared/hotkeys.ts';
import { actions } from './actions';
import { actionOfKey, assignKeys, rivalsOf } from './bindings';

const undo = { id: 'undo', keys: ['Ctrl+KeyZ'] };
const redo = { id: 'redo', keys: ['Ctrl+KeyY', 'Ctrl+Shift+KeyZ'] };
const both = [undo, redo];

describe('hotkeys', () => {
	it('replaces the keys of an action', () => {
		const choices = assignKeys(both, {}, 'undo', ['KeyU']);
		expect(actionOfKey(both, choices, 'KeyU')).toBe(undo);
		expect(actionOfKey(both, choices, 'Ctrl+KeyZ')).toBeUndefined();
	});

	it('takes a key from the action that had it, which keeps its others', () => {
		const choices = assignKeys(both, {}, 'undo', ['Ctrl+KeyY']);
		expect(actionOfKey(both, choices, 'Ctrl+KeyY')).toBe(undo);
		expect(choices.redo).toEqual(['Ctrl+Shift+KeyZ']);
	});

	it('forgets choices that are the default again', () => {
		const changed = assignKeys(both, {}, 'undo', ['KeyU']);
		expect(assignKeys(both, changed, 'undo', undo.keys)).toEqual({});
	});

	it('lets an action go without a key', () => {
		const choices = assignKeys(both, {}, 'undo', []);
		expect(actionOfKey(both, choices, 'Ctrl+KeyZ')).toBeUndefined();
	});

	it('lets an action for notes share the key of another one', () => {
		const tool = { id: 'tool', keys: ['Digit1'] };
		const column = { id: 'column', keys: ['Digit1'], isForNotes: true };
		const shared = [tool, column, undo];
		expect(assignKeys(shared, {}, 'undo', ['Digit1'])).toEqual({ tool: [], undo: ['Digit1'] });
		expect(assignKeys(shared, { column: ['KeyP'] }, 'column', ['Digit1'])).toEqual({});
	});

	it('has defaults that can be saved and do not collide', () => {
		const keys = actions.flatMap((action) => action.keys);
		for (const action of actions) {
			const rivalKeys = rivalsOf(actions, action).flatMap((rival) => rival.keys);
			expect(new Set(rivalKeys).size).toBe(rivalKeys.length);
		}
		expect(keys.filter((key) => !hotkeyPattern.test(key))).toEqual([]);
		expect(new Set(actions.map((action) => action.id)).size).toBe(actions.length);
	});
});
