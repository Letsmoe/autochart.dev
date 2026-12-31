/** The tour about light elements, from adding one to letting it move with the song. */
import type { TourStep } from './steps';
import { addedElement, changedShow, movedWhilePaused, playedAndPaused, setCue } from './watches';

const elements = { tab: 'elements' } as const;

/** Only for sites that offer basic shows. */
export const basicShowStep = 'element-basic';

export const elementSteps: TourStep[] = [
	{
		id: 'element-idea',
		title: 'Build with light',
		targets: ['view'],
		text: [
			'The lamps of a stage are always in the same place. Elements are your own: lines, rings and stars that you put wherever you want, and that can move and change with the song. Let’s build a first one together.'
		],
		prepare: elements
	},
	{
		id: 'element-look',
		title: 'Look around first',
		targets: ['view'],
		text: [
			'You are not tied to the player’s place here. Drag to turn the view, right-drag to slide it, and use the wheel to go closer. If you get lost, ',
			{ action: 'elementFocus' },
			' brings you back to the element you chose, or to the player.'
		],
		prepare: elements
	},
	{
		id: 'element-room',
		title: 'Where to put things',
		targets: ['view'],
		text: [
			'The notes need the lane, so stay 1.5 m away from the middle or above 3 m. Anything between 10 and 30 m ahead is easy to see. In numbers, X is left and right, Y is the height, and Z is minus in front of the player: −10 is ten metres ahead.'
		],
		prepare: elements
	},
	{
		id: basicShowStep,
		title: 'Don’t want to start empty?',
		targets: ['basic-show'],
		text: [
			'This writes a whole light show for your song. Choose a theme and how much should happen, then press “Generate for the whole song”. You can change everything in it afterwards, so it is a good way to see how a show is made.'
		],
		prepare: elements
	},
	{
		id: 'element-add',
		title: 'Add your first element',
		targets: ['element-tools', 'view'],
		text: [
			'Press “Add an element” ',
			{ action: 'elementAdd' },
			' and click a picture. Take “Line” for now. It looks simple, but most big shows are made of many lines.'
		],
		prepare: elements,
		watch: addedElement
	},
	{
		id: 'element-handles',
		title: 'Put it in its place',
		targets: ['element-bar', 'view'],
		text: [
			'Pull one of the arrows to move it. “Turn” and “Scale” change what the handles do. Hold Ctrl to go in even steps, which makes it easy to line things up, or type exact numbers under “Place”.'
		],
		prepare: elements,
		watch: changedShow,
		lingerMilliseconds: 6000
	},
	{
		id: 'element-looks',
		title: 'Make it belong to the stage',
		targets: ['element-bar', 'view'],
		text: [
			'Open “Colours”. With “Follows” the element lights up together with a group of lamps, so it fits your lights without any extra work. “Copies” makes many out of one, and “Motion” keeps it spinning, swaying or floating.'
		],
		prepare: elements
	},
	{
		id: 'element-time',
		title: 'Now go to a later beat',
		targets: ['timeline', 'view'],
		text: [
			'So far your element looks the same through the whole song. Let’s change that. Go a few beats ahead with ',
			{ action: 'stepForward' },
			', or click the beat numbers in the timeline. Best is a moment where the music changes.'
		],
		prepare: elements,
		watch: movedWhilePaused
	},
	{
		id: 'element-cue',
		title: 'Tell it what to do',
		targets: ['element-bar', 'view'],
		text: [
			'Move the element, or give it another colour. Then press “Set a cue” ',
			{ action: 'elementCue' },
			'. A cue means: at this beat, look like this. Everything before it stays as it was.'
		],
		prepare: elements,
		watch: setCue,
		lingerMilliseconds: 2500
	},
	{
		id: 'element-timeline',
		title: 'Your cue is a block',
		targets: ['timeline', 'view'],
		text: [
			'The block starts where the change begins and ends where it is finished. Drag it to move the change to another beat. Click it to open “Timing”, where you choose how long it takes: short feels like a hit, long feels calm.'
		],
		prepare: elements
	},
	{
		id: 'element-play',
		title: 'Watch it',
		targets: ['view', 'playback'],
		text: [
			'Go to the start ',
			{ action: 'toStart' },
			' and press play ',
			{ action: 'play' },
			'. The change should end right on the beat you chose. Pause when you have seen it.'
		],
		prepare: elements,
		watch: playedAndPaused
	},
	{
		id: 'element-light',
		title: 'Not everything at once',
		targets: ['element-bar', 'element-tools', 'view'],
		text: [
			'“Appear” switches an element on at the current beat, and “Vanish” switches it off. Save some for later in the song, so there is always something new to see. “Hide the stage” leaves only what you built yourself.'
		],
		prepare: elements
	},
	{
		id: 'element-tree',
		title: 'Find everything again',
		targets: ['panels'],
		text: [
			'All your elements are in this list, and a click chooses one. Hold Shift to choose several and press ',
			{ action: 'elementGroup' },
			' to make them a group. A group moves and gets cues like a single element. Have fun with it!'
		],
		prepare: elements
	}
];
