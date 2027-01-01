/** The first tour, through the whole workspace. The others go into each part of it. */
import type { TourStep } from './steps';
import {
	changedObjects,
	choseAnotherTool,
	closedHotkeys,
	movedWhilePaused,
	openedBothTabs,
	placedSomething,
	playedAndPaused,
	selectedSeveral,
	switchedMode
} from './watches';

const notes = { tab: 'edit', mode: 'notes' } as const;

export const workspaceSteps: TourStep[] = [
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
		prepare: notes,
		watch: choseAnotherTool
	},
	{
		id: 'place',
		title: 'Place a note',
		targets: ['view'],
		text: [
			'Click the square where the player should cut. If you hold the button and drag, you aim the arrow at the same time. Right-click a note here to remove it. Good places are the sounds you would tap along to, such as a drum.'
		],
		prepare: { ...notes, placing: true },
		watch: placedSomething
	},
	{
		id: 'change',
		title: 'Move it somewhere else',
		targets: ['view'],
		text: [
			'The hand shows that you can grab a note. Drag it to another square, and you see where it will land before you let go. Hold Alt while you drag to turn the note instead.'
		],
		prepare: { ...notes, placing: true },
		watch: changedObjects
	},
	{
		id: 'select',
		title: 'Change many notes at once',
		targets: ['timeline', 'selection-menu', 'view'],
		isBesideFirst: true,
		text: [
			'Drag a box around some notes in the timeline. They get a white rim in the view too, and a bar appears above them: you can mirror them, copy them to the next chorus, or press “Regenerate” ',
			{ action: 'regenerate' },
			' to get new notes for just this part.'
		],
		prepare: { mode: 'notes' },
		watch: selectedSeveral,
		lingerMilliseconds: 7000
	},
	{
		id: 'menu',
		title: 'Right-click for more',
		targets: ['timeline'],
		text: [
			'A right click in the timeline opens a menu for exactly that place. You can paste or play from there, repeat a part, or change how fast the notes fly. On a note it also has everything you can do with the note.'
		],
		prepare: { mode: 'notes', clearSelection: true }
	},
	{
		id: 'finish',
		title: 'Let the editor help you',
		targets: ['finish', 'timeline'],
		isBesideFirst: true,
		text: [
			'You don’t have to place every note yourself. Map the first part the way you like it, then press “Finish in my style” ',
			{ action: 'continue' },
			'. It writes the rest of the song so that it feels like your part. If you don’t like it, undo ',
			{ action: 'undo' },
			' takes it back.'
		],
		prepare: { ...notes, clearSelection: true }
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
		prepare: { ...notes, clearSelection: true },
		watch: openedBothTabs
	},
	{
		id: 'view-menu',
		title: 'See it your way',
		targets: ['view-menu', 'view'],
		text: [
			'“View” changes only what you see and hear, never the level. Look around with the free camera, turn off the work light to see how dark the room really is, or set how loud the cuts are. To place notes, go back to the player’s camera.'
		]
	},
	{
		id: 'hints',
		title: 'Check it before you share it',
		targets: ['panels'],
		text: [
			'“Hints” lists the places that are hard or impossible to play, each with a picture of the notes it is about. Click one to go there and fix it. If the list is empty, you are good to go.'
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
			' to see the list, then close it again.'
		],
		watch: closedHotkeys
	},
	{
		id: 'tours',
		title: 'There is more to find',
		targets: ['tours'],
		text: [
			'This was only the first walk. Behind this hat is a short tour for every part of the editor, from arcs and walls to 360° levels. Take one whenever you need it.'
		]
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
