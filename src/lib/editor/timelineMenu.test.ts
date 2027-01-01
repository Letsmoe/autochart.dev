import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { emptyBeatmap, type Beatmap, type Note } from '#lib/level/index.ts';
import { lessonLevel } from '#lib/learn/level.ts';
import { EditorState } from './editorState.svelte';
import { timelineMenu, type MenuPlace } from './timelineMenu';

const first: Note = { beat: 1, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 };
const second: Note = { ...first, beat: 3, direction: 0 };

/** Stands for the browser's player, which these tests do not hear. */
class SilentAudio {
	pause = () => {};
	removeAttribute = () => {};
}

beforeAll(() => vi.stubGlobal('Audio', SilentAudio));
afterAll(() => vi.unstubAllGlobals());

function editorWith(beatmap: Partial<Beatmap>): EditorState {
	const level = lessonLevel('yourTurn', new Uint8Array(), { ...emptyBeatmap(), ...beatmap });
	return new EditorState(level, { progressId: '', publishedId: '', isKept: true });
}

function entriesOf(editor: EditorState, place: MenuPlace) {
	return timelineMenu(editor, place).flat();
}

function run(editor: EditorState, place: MenuPlace, label: string): string | void {
	const entry = entriesOf(editor, place).find((other) => other.label === label);
	expect(entry, label).toBeDefined();
	return entry?.run();
}

describe('timeline menu', () => {
	it('offers to change only what is there', () => {
		const editor = editorWith({ notes: [first, second] });
		const labelsAt = (place: MenuPlace) => entriesOf(editor, place).map(({ label }) => label);
		expect(labelsAt({ beat: 2 })).not.toContain('Delete');
		editor.select(first, false);
		expect(labelsAt({ beat: 1, object: first })).toContain('Make a chain');
		expect(labelsAt({ beat: 1, object: first })).not.toContain('Join with an arc');
		editor.select(second, true);
		expect(labelsAt({ beat: 1, object: first })).toContain('Join with an arc');
	});

	it('changes the jump speed at the beat and tells once what that needs', () => {
		const editor = editorWith({});
		const label = 'Change the jump speed here';
		expect(run(editor, { beat: 4 }, label)).toContain('1.40');
		expect(run(editor, { beat: 6 }, label)).toBeUndefined();
		const { jumpSpeedEvents } = editor.difficulty.beatmap;
		expect(jumpSpeedEvents.map(({ beat }) => beat)).toEqual([4, 6]);
		const object = jumpSpeedEvents[0];
		expect(entriesOf(editor, { beat: 4, object }).map((entry) => entry.label)).not.toContain(label);
	});

	it('selects to both sides of the beat', () => {
		const editor = editorWith({ notes: [first, second] });
		run(editor, { beat: 3 }, 'Select everything before');
		expect([...editor.selection]).toEqual([first]);
		run(editor, { beat: 3 }, 'Select everything from here on');
		expect([...editor.selection]).toEqual([second]);
	});

	it('offers nothing for notes in the lights', () => {
		const editor = editorWith({});
		editor.mode = 'lights';
		const labels = entriesOf(editor, { beat: 2 }).map(({ label }) => label);
		expect(labels).not.toContain('Change the jump speed here');
		expect(labels).toContain('Paste here');
	});
});

describe('selecting', () => {
	it('keeps the others for a drag, but not for a single choice', () => {
		const editor = editorWith({ notes: [first, second] });
		editor.selectAll();
		editor.select(first, false);
		expect(editor.selection.size).toBe(2);
		editor.selectOnly(first);
		expect([...editor.selection]).toEqual([first]);
	});
});
