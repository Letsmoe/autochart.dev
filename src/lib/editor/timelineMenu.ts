/** What a right click on the timeline offers. */
import type { LevelObject } from '#lib/level/index.ts';
import type { EditorState } from './editorState.svelte';
import type { Rewriting } from './rewriting.svelte';

export interface MenuEntry {
	label: string;
	/** An id from `actions.ts`, to show its key. */
	action?: string;
	/** May return a message for the user, such as why nothing happened. */
	run(): string | void;
}

export interface MenuPlace {
	beat: number;
	/** What is under the pointer. It is selected, maybe together with others. */
	object?: LevelObject;
}

/** What a new speed change adds to the level's note jump speed, to be set exactly afterwards. */
const firstSpeedChange = 2;

function selectionEntries(editor: EditorState, rewriting: Rewriting | undefined): MenuEntry[] {
	const entries: MenuEntry[] = [
		{ label: 'Copy', action: 'copy', run: () => editor.copySelection() },
		{ label: 'Cut', action: 'cut', run: () => editor.cutSelection() }
	];
	if (!editor.elements.active) {
		entries.push({ label: 'Mirror', action: 'mirror', run: () => editor.mirrorSelection() });
	}
	if (editor.mode === 'notes' && !editor.elements.active) {
		entries.push(...noteEntries(editor));
	}
	if (rewriting !== undefined && !editor.elements.active && editor.selection.size > 1) {
		entries.push({
			label: 'Regenerate',
			action: 'regenerate',
			run: () => void rewriting.regenerateSelection()
		});
	}
	entries.push({ label: 'Delete', action: 'delete', run: () => editor.deleteSelection() });
	return entries;
}

function noteEntries(editor: EditorState): MenuEntry[] {
	const entries: MenuEntry[] = [
		{ label: 'Swap top and bottom', action: 'flip', run: () => editor.flipSelection() }
	];
	if (editor.hasColors) {
		entries.push({ label: 'Swap colours', action: 'swapColors', run: () => editor.swapColors() });
	}
	if (editor.canAddArc) {
		entries.push({ label: 'Join with an arc', action: 'arc', run: () => editor.addArc() });
	}
	if (editor.canAddChain) {
		entries.push({ label: 'Make a chain', action: 'chain', run: () => editor.addChain() });
	}
	return entries;
}

function changeSpeed(editor: EditorState, beat: number): string | void {
	const isFirst = editor.difficulty.beatmap.jumpSpeedEvents.length === 0;
	editor.placeJumpSpeed(beat, firstSpeedChange);
	if (isFirst) {
		return 'Set how much faster under “Values”. Players need Beat Saber 1.40 or newer.';
	}
}

function playFrom(editor: EditorState, beat: number): void {
	editor.seekBeat(beat);
	if (!editor.playback.playing) {
		editor.playback.toggle();
	}
}

function placeEntries(editor: EditorState, { beat, object }: MenuPlace): MenuEntry[] {
	const { jumpSpeedEvents } = editor.difficulty.beatmap;
	const isSpeedChange = jumpSpeedEvents.some((event) => event === object);
	const entries: MenuEntry[] = [
		{ label: 'Paste here', action: 'paste', run: () => editor.pasteAt(beat) }
	];
	if (editor.mode === 'notes' && !editor.elements.active && !isSpeedChange) {
		entries.push({
			label: 'Change the jump speed here',
			run: () => changeSpeed(editor, beat)
		});
	}
	entries.push(
		{ label: 'Move the cursor here', run: () => editor.seekBeat(beat) },
		{ label: 'Play from here', run: () => playFrom(editor, beat) },
		{ label: 'Repeat 8 beats from here', run: () => editor.repeatFrom(beat) }
	);
	return entries;
}

function rangeEntries(editor: EditorState, beat: number): MenuEntry[] {
	const entries: MenuEntry[] = [
		{ label: 'Select everything before', run: () => editor.selectBeats(-Infinity, beat) },
		{ label: 'Select everything from here on', run: () => editor.selectBeats(beat, Infinity) }
	];
	if (editor.span !== undefined) {
		entries.push(
			{ label: 'Select the marked span', action: 'selectAll', run: () => editor.selectAll() },
			{ label: 'Clear the marked span', run: () => editor.clearSpan() }
		);
	}
	return entries;
}

/** Groups of entries, for what is under the pointer first. */
export function timelineMenu(
	editor: EditorState,
	place: MenuPlace,
	rewriting?: Rewriting
): MenuEntry[][] {
	const groups = [placeEntries(editor, place), rangeEntries(editor, place.beat)];
	if (place.object === undefined) {
		return groups;
	}
	return [selectionEntries(editor, rewriting), ...groups];
}
