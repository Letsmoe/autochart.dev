/** What a step of a tour is, and the steps of the first one, through the whole workspace. */
import type { ElementShow } from '#lib/elements/model.ts';
import type { LevelObject } from '#lib/level/index.ts';
import type { Mode, Span, Tool } from '../editorState.svelte';
import type { LightBrush } from '../lighting';
import {
	choseAnotherTool,
	closedHotkeys,
	movedWhilePaused,
	openedBothTabs,
	placedSomething,
	playedAndPaused,
	selectedSeveral,
	switchedMode
} from './watches';

/** What of the workspace tells whether the person did what a step asks for. */
export interface Snapshot {
	playing: boolean;
	seconds: number;
	tool: Tool;
	direction: number;
	/** Notes, bombs and walls of the current difficulty. */
	objects: readonly LevelObject[];
	selection: ReadonlySet<LevelObject>;
	mode: Mode;
	tab: string;
	/** The hotkey dialog is open. */
	helping: boolean;
	/** The name of the lights the pointer is on. */
	hoveredLight: string | undefined;
	brush: LightBrush;
	lightCount: number;
	span: Span | undefined;
	show: ElementShow;
	elementCount: number;
	cueCount: number;
}

/** How the workspace has to be for a step's target to be there. */
export interface Preparation {
	tab?: string;
	mode?: Mode;
	/** Paused and seen by the player's camera, as placing in the 3D view needs it. */
	placing?: boolean;
	/** So that no selection menu lies where the step is explained. */
	clearSelection?: boolean;
}

/** Gets every change after the step began, and answers whether the step is done. */
export type Watch = (now: Snapshot) => boolean;

export interface TourStep {
	id: string;
	title: string;
	/** Values of `data-tour`. Without the first one the step is skipped. */
	targets: string[];
	/** Text, and the keys of actions from `actions.ts`. */
	text: (string | { action: string })[];
	prepare?: Preparation;
	watch?: (start: Snapshot) => Watch;
	/** The step asks for the Tab key, so it must not move the focus into the card. */
	usesTab?: boolean;
	/** Before moving on by itself, where the result is worth a longer look. */
	lingerMilliseconds?: number;
}

export const tourSteps: TourStep[] = [
	{
		id: 'play',
		title: 'Hear your level',
		targets: ['view', 'playback'],
		text: [
			'This is your level as a player sees it. Press the play button ',
			{ action: 'play' },
			' to listen, then press it once more to pause.'
		],
		watch: playedAndPaused
	},
	{
		id: 'scroll',
		title: 'Move through the song',
		targets: ['view'],
		text: [
			'While paused, turn the mouse wheel over the stage, or use ',
			{ action: 'stepBack' },
			' ',
			{ action: 'stepForward' },
			'. The grid shows the spot you are editing.'
		],
		prepare: { placing: true },
		watch: movedWhilePaused
	},
	{
		id: 'tools',
		title: 'Pick what to place',
		targets: ['tools', 'direction'],
		text: [
			'Choose a left or right note, a bomb or a wall, and which way to cut. Try another one, for example ',
			{ action: 'toolRight' },
			' or ',
			{ action: 'directionUp' },
			'.'
		],
		prepare: { tab: 'edit', mode: 'notes' },
		watch: choseAnotherTool
	},
	{
		id: 'place',
		title: 'Place a note',
		targets: ['view'],
		text: [
			'Click a square of the grid to place what you picked. Drag from a square to aim the cut, and right-click to delete. Once you have placed a few notes, “Finish in my style” ',
			{ action: 'continue' },
			' writes the rest of the song the way you did.'
		],
		prepare: { tab: 'edit', mode: 'notes', placing: true },
		watch: placedSomething
	},
	{
		id: 'select',
		title: 'Select several at once',
		targets: ['timeline', 'selection-menu'],
		text: [
			'The timeline shows the whole song. Drag a box over its lanes to select several things; what you can do with them appears right above, such as writing that part anew.'
		],
		prepare: { mode: 'notes' },
		watch: selectedSeveral,
		lingerMilliseconds: 5000
	},
	{
		id: 'lights',
		title: 'Notes and lights',
		targets: ['modes', 'timeline'],
		text: [
			'The timeline edits notes, lights or light elements. Switch to Lights here, or press ',
			{ action: 'switchMode' },
			'. Lights and Elements have tours of their own, which start when you open them.'
		],
		prepare: { mode: 'notes', clearSelection: true },
		usesTab: true,
		watch: switchedMode
	},
	{
		id: 'tabs',
		title: 'Difficulties and stage',
		targets: ['panels'],
		text: [
			'Open Difficulties, where you can generate easier and harder versions of your level. Then open Stage to choose where it is played.'
		],
		prepare: { tab: 'edit', mode: 'notes', clearSelection: true },
		watch: openedBothTabs
	},
	{
		id: 'hotkeys',
		title: 'Keys for everything',
		targets: ['hotkeys'],
		text: [
			'Press ',
			{ action: 'help' },
			' or this button to see all keys and change the ones you like, then close the window. You can start this tour again from there.'
		],
		watch: closedHotkeys
	},
	{
		id: 'share',
		title: 'Keep it and share it',
		targets: ['download', 'publish'],
		text: [
			'Download ',
			{ action: 'download' },
			' saves the level as a zip for the game. Publish puts it on this site for others. Have fun!'
		]
	}
];
