/**
 * Everything in the editor that a key can do. A new entry shows up in the hotkey dialog by itself;
 * its key is shown on a button through `<Kbd action="…" />`.
 */
import { snapChoices, type EditorState, type Tool } from '../editorState.svelte';
import type { ElementHandles } from '#lib/preview/elementGizmo.ts';
import type { Rewriting } from '../rewriting.svelte';

/** What an action works with: the level, and what the workspace around it can do. */
export interface EditorCommands {
	editor: EditorState;
	rewriting: Rewriting;
	download: () => void;
	showHelp: () => void;
	/** Shows the light elements that can be added. */
	showPalette: () => void;
	/** Brings the camera to the chosen elements, or back to the player's place if there are none. */
	showChosen: () => void;
}

interface Action {
	/** Saved with the choices of accounts, so it must stay. */
	id: string;
	group: string;
	label: string;
	/** In the form of `hotkeyPattern`. The first one is shown on buttons. */
	keys: string[];
	/** Also while the user types in a field, where the key means nothing. */
	worksInFields?: boolean;
	/** May return a message for the user, such as why nothing happened. */
	run(commands: EditorCommands): string | void;
}

function chooseDirection(editor: EditorState, direction: number): void {
	editor.direction = direction;
	editor.setSelected({ direction });
}

function direction(id: string, label: string, key: string, value: number): Action {
	return {
		id,
		group: 'Cut direction',
		label,
		keys: [key],
		run: ({ editor }) => chooseDirection(editor, value)
	};
}

function tool(id: string, label: string, key: string, value: Tool): Action {
	return {
		id,
		group: 'Place',
		label,
		keys: [key],
		run: ({ editor }) => {
			editor.tool = value;
		}
	};
}

/** Moves the selection by lines of the timeline's grid, columns and rows. */
function move(id: string, label: string, key: string, by: [number, number, number]): Action {
	const [lines, columns, rows] = by;
	return {
		id,
		group: 'Selection',
		label,
		keys: [key],
		run: ({ editor }) => editor.moveSelection(lines / editor.snap, columns, rows)
	};
}

function changeSnap(editor: EditorState, step: number): void {
	const index = snapChoices.indexOf(editor.snap) + step;
	editor.snap = snapChoices[Math.min(snapChoices.length - 1, Math.max(0, index))];
}

function switchMode(editor: EditorState): string | void {
	if (editor.elements.active) {
		return 'The timeline shows cues while the Elements panel is open.';
	}
	const other = { notes: 'lights', lights: 'notes' } as const;
	editor.mode = other[editor.mode];
	editor.selection = new Set();
}

function clearSelection(editor: EditorState): void {
	editor.selection = new Set();
	editor.elements.select(undefined, false);
	editor.span = undefined;
}

function elementHandles(id: string, label: string, key: string, value: ElementHandles): Action {
	return {
		id,
		group: 'Light elements',
		label,
		keys: [key],
		run: ({ editor }) => {
			editor.elements.handles = value;
		}
	};
}

function setCue({ elements }: EditorState): string | void {
	if (elements.selected.length === 0) {
		return 'Choose a light element to set a cue for it.';
	}
	return elements.setCue();
}

function showChosen({ editor, showChosen }: EditorCommands): string | void {
	if (!editor.elements.active) {
		return 'Open the Elements panel to look at light elements.';
	}
	showChosen();
}

export const actions: Action[] = [
	{
		id: 'play',
		group: 'Song',
		label: 'Play or pause',
		keys: ['Space'],
		run: ({ editor }) => editor.playback.toggle()
	},
	{
		id: 'stepBack',
		group: 'Song',
		label: 'One grid line back',
		keys: ['ArrowLeft'],
		run: ({ editor }) => editor.stepCursor(-1)
	},
	{
		id: 'stepForward',
		group: 'Song',
		label: 'One grid line forward',
		keys: ['ArrowRight'],
		run: ({ editor }) => editor.stepCursor(1)
	},
	{
		id: 'toStart',
		group: 'Song',
		label: 'To the start',
		keys: ['Home'],
		run: ({ editor }) => editor.playback.seek(0)
	},
	{
		id: 'coarserGrid',
		group: 'Song',
		label: 'Coarser grid',
		keys: ['BracketLeft'],
		run: ({ editor }) => changeSnap(editor, -1)
	},
	{
		id: 'finerGrid',
		group: 'Song',
		label: 'Finer grid',
		keys: ['BracketRight'],
		run: ({ editor }) => changeSnap(editor, 1)
	},
	tool('toolLeft', 'Left note', 'Digit1', 'left'),
	tool('toolRight', 'Right note', 'Digit2', 'right'),
	tool('toolBomb', 'Bomb', 'Digit3', 'bomb'),
	tool('toolWall', 'Wall', 'Digit4', 'wall'),
	{
		id: 'switchMode',
		group: 'Place',
		label: 'Notes or lights',
		keys: ['Tab'],
		run: ({ editor }) => switchMode(editor)
	},
	direction('directionUpLeft', 'Up left', 'KeyQ', 4),
	direction('directionUp', 'Up', 'KeyW', 0),
	direction('directionUpRight', 'Up right', 'KeyE', 5),
	direction('directionLeft', 'Left', 'KeyA', 2),
	{ ...direction('directionDown', 'Down', 'KeyS', 1), keys: ['KeyS', 'KeyX'] },
	direction('directionRight', 'Right', 'KeyD', 3),
	direction('directionDownLeft', 'Down left', 'KeyZ', 6),
	direction('directionDownRight', 'Down right', 'KeyC', 7),
	direction('directionAny', 'Any direction', 'KeyF', 8),
	{
		id: 'selectAll',
		group: 'Selection',
		label: 'Select all, or all of the marked span',
		keys: ['Ctrl+KeyA'],
		run: ({ editor }) => editor.selectAll()
	},
	{
		id: 'clearSelection',
		group: 'Selection',
		label: 'Clear the selection and the span',
		keys: ['Escape'],
		run: ({ editor }) => clearSelection(editor)
	},
	move('moveLeft', 'Move left', 'Shift+ArrowLeft', [0, -1, 0]),
	move('moveRight', 'Move right', 'Shift+ArrowRight', [0, 1, 0]),
	move('moveUp', 'Move up', 'Shift+ArrowUp', [0, 0, 1]),
	move('moveDown', 'Move down', 'Shift+ArrowDown', [0, 0, -1]),
	move('moveEarlier', 'Move earlier', 'Alt+ArrowLeft', [-1, 0, 0]),
	move('moveLater', 'Move later', 'Alt+ArrowRight', [1, 0, 0]),
	{
		id: 'mirror',
		group: 'Selection',
		label: 'Mirror',
		keys: ['KeyM'],
		run: ({ editor }) => editor.mirrorSelection()
	},
	{
		id: 'swapColors',
		group: 'Selection',
		label: 'Swap the colours',
		keys: ['KeyV'],
		run: ({ editor }) => editor.swapColors()
	},
	{
		id: 'regenerate',
		group: 'Selection',
		label: 'Regenerate the selected part',
		keys: ['KeyG'],
		run: ({ rewriting }) => void rewriting.regenerateSelection()
	},
	{
		id: 'continue',
		group: 'Selection',
		label: 'Finish the song in your style, from the selection or the last note',
		keys: ['KeyH'],
		run: ({ rewriting }) => void rewriting.continueNotes()
	},
	{
		id: 'arc',
		group: 'Selection',
		label: 'Arc between two notes',
		keys: ['KeyR'],
		run: ({ editor }) => editor.addArc()
	},
	{
		id: 'chain',
		group: 'Selection',
		label: 'Chain from a note',
		keys: ['KeyT'],
		run: ({ editor }) => editor.addChain()
	},
	{
		id: 'delete',
		group: 'Selection',
		label: 'Delete',
		keys: ['Delete', 'Backspace'],
		run: ({ editor }) => editor.deleteSelection()
	},
	{
		id: 'elementAdd',
		group: 'Light elements',
		label: 'Add an element',
		keys: ['Shift+KeyA'],
		run: ({ showPalette }) => showPalette()
	},
	{
		id: 'elementGroup',
		group: 'Light elements',
		label: 'Group the chosen elements',
		keys: ['Ctrl+KeyG'],
		run: ({ editor }) => editor.elements.group()
	},
	{
		id: 'elementUngroup',
		group: 'Light elements',
		label: 'Take the chosen group apart',
		keys: ['Ctrl+Shift+KeyG'],
		run: ({ editor }) => editor.elements.ungroup()
	},
	elementHandles('elementMove', 'Handles to move', 'Shift+KeyW', 'translate'),
	elementHandles('elementTurn', 'Handles to turn', 'Shift+KeyE', 'rotate'),
	elementHandles('elementScale', 'Handles to scale', 'Shift+KeyR', 'scale'),
	{
		id: 'elementFocus',
		group: 'Light elements',
		label: 'Bring the camera to the chosen element',
		keys: ['Shift+KeyF'],
		run: showChosen
	},
	{
		id: 'elementCue',
		group: 'Light elements',
		label: 'Set a cue here',
		keys: ['KeyK'],
		run: ({ editor }) => setCue(editor)
	},
	{
		id: 'elementDuplicate',
		group: 'Light elements',
		label: 'Duplicate',
		keys: ['Ctrl+KeyD'],
		run: ({ editor }) => editor.elements.duplicate()
	},
	{
		id: 'copy',
		group: 'Edit',
		label: 'Copy',
		keys: ['Ctrl+KeyC'],
		run: ({ editor }) => editor.copySelection()
	},
	{
		id: 'cut',
		group: 'Edit',
		label: 'Cut',
		keys: ['Ctrl+KeyX'],
		run: ({ editor }) => editor.cutSelection()
	},
	{
		id: 'paste',
		group: 'Edit',
		label: 'Paste under the pointer, or at the cursor',
		keys: ['Ctrl+KeyV'],
		run: ({ editor }) => editor.pasteAtPointer()
	},
	{
		id: 'undo',
		group: 'Edit',
		label: 'Undo',
		keys: ['Ctrl+KeyZ'],
		run: ({ editor }) => editor.undo()
	},
	{
		id: 'redo',
		group: 'Edit',
		label: 'Redo',
		keys: ['Ctrl+KeyY', 'Ctrl+Shift+KeyZ'],
		run: ({ editor }) => editor.redo()
	},
	{
		id: 'download',
		group: 'Edit',
		label: 'Download the level',
		keys: ['Ctrl+KeyS'],
		worksInFields: true,
		run: ({ download }) => download()
	},
	{
		id: 'help',
		group: 'Edit',
		label: 'Show the hotkeys',
		keys: ['F1', 'Shift+Slash'],
		run: ({ showHelp }) => showHelp()
	}
];

export const actionGroups = [...new Set(actions.map((action) => action.group))];
