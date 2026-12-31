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
	chosenElementCount: number;
	stageName: string;
	/** Of the sabers, lights and walls, as one text to compare. */
	colors: string;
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
	/** The card keeps clear of the first target only, where there is no room beside all of them. */
	isBesideFirst?: boolean;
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
		targets: ['view', 'playback', 'timeline'],
		text: [
			'Here you see your level like a player does, and the timeline below shows the whole song. Press play ',
			{ action: 'play' },
			' and watch the notes arrive with the music. Press it again to pause, because you can only place notes while the song stands still.'
		],
		watch: playedAndPaused
	},
	{
		id: 'scroll',
		title: 'Go to the right moment',
		targets: ['view', 'timeline'],
		text: [
			'A note always goes to the moment the song stands at. Turn the mouse wheel or press ',
			{ action: 'stepBack' },
			' and ',
			{ action: 'stepForward' },
			' to move there. “Grid” sets how far one step goes: 1/1 is a whole beat, and 1/4 is small enough for fast drums.'
		],
		prepare: { placing: true },
		watch: movedWhilePaused
	},
	{
		id: 'tools',
		title: 'Choose a hand and a direction',
		targets: ['tools', 'direction'],
		text: [
			'“Left” and “Right” are the hands of the player, and the arrow is the way they cut. After a cut down the same hand is at the bottom, so give it an arrow up next. Try ',
			{ action: 'toolRight' },
			' for the right hand or ',
			{ action: 'directionUp' },
			' for a cut up.'
		],
		prepare: { tab: 'edit', mode: 'notes' },
		watch: choseAnotherTool
	},
	{
		id: 'place',
		title: 'Place a note',
		targets: ['view'],
		text: [
			'Click the square where the player should cut. If you hold the button and drag, you aim the arrow at the same time. Right-click a note to remove it. Good places are the sounds you would tap along to, such as a drum.'
		],
		prepare: { tab: 'edit', mode: 'notes', placing: true },
		watch: placedSomething
	},
	{
		id: 'finish',
		title: 'Let the editor help you',
		targets: ['panels', 'timeline'],
		isBesideFirst: true,
		text: [
			'You don’t have to place every note yourself. Map the first part the way you like it, then press “Finish in my style” ',
			{ action: 'continue' },
			'. It writes the rest of the song so that it feels like your part. If you don’t like it, undo ',
			{ action: 'undo' },
			' takes it back.'
		],
		prepare: { tab: 'edit', mode: 'notes', clearSelection: true }
	},
	{
		id: 'select',
		title: 'Change many notes at once',
		targets: ['timeline', 'selection-menu'],
		text: [
			'Drag a box around some notes in the timeline. A bar appears above them: you can mirror them, copy them to the next chorus, or press “Regenerate” ',
			{ action: 'regenerate' },
			' to get new notes for just this part.'
		],
		prepare: { mode: 'notes' },
		watch: selectedSeveral,
		lingerMilliseconds: 7000
	},
	{
		id: 'lights',
		title: 'The lights are here too',
		targets: ['modes', 'timeline'],
		text: [
			'Notes and lights share this timeline, and you switch between them here or with ',
			{ action: 'switchMode' },
			'. Do the notes first. Then you know the big moments of the song, and those are the ones that deserve the big lights.'
		],
		prepare: { mode: 'notes', clearSelection: true },
		usesTab: true,
		watch: switchedMode
	},
	{
		id: 'tabs',
		title: 'Difficulties and the stage',
		targets: ['panels', 'panel-bar'],
		text: [
			'The icons at the edge open more panels. In “Difficulties” you add an easier or a harder version, so more people can play your level. In “Stage” you choose the room it is played in. Open both once.'
		],
		prepare: { tab: 'edit', mode: 'notes', clearSelection: true },
		watch: openedBothTabs
	},
	{
		id: 'hints',
		title: 'Check it before you share it',
		targets: ['panels'],
		text: [
			'“Hints” lists the places that are hard or impossible to play, such as a note inside a wall or the same swing twice in a row. Click one to go there and fix it. If the list is empty, you are good to go.'
		],
		prepare: { tab: 'hints' }
	},
	{
		id: 'hotkeys',
		title: 'Work faster with keys',
		targets: ['hotkeys'],
		text: [
			'Almost everything has a key, and you can change each of them. Press ',
			{ action: 'help' },
			' to see the list, then close it again. If you ever want to see this tour again, you can start it from there.'
		],
		watch: closedHotkeys
	},
	{
		id: 'share',
		title: 'Play it, then share it',
		targets: ['download', 'publish'],
		text: [
			'Your work is saved as you go. “Download” ',
			{ action: 'download' },
			' gives you a zip for the game, so play it yourself first. When it feels good, “Publish” puts it on this site for everyone. Have fun!'
		]
	}
];
