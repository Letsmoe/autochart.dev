/** The tour about light elements, from adding one to letting it move with the song. */
import type { TourStep } from './steps';
import { addedElement, changedShow, movedWhilePaused, playedAndPaused, setCue } from './watches';

const elements = { tab: 'elements' } as const;

/** Only for sites that offer basic shows. */
export const basicShowStep = 'element-basic';

export const elementSteps: TourStep[] = [
	{
		id: 'element-idea',
		title: 'Shapes made of light',
		targets: ['view'],
		text: [
			'Lines, rings and stars around the lane that move and change with the song. Let’s build one.'
		],
		prepare: elements
	},
	{
		id: 'element-look',
		title: 'Look around',
		targets: ['view'],
		text: [
			'Drag to turn, right-drag to slide, wheel to zoom. ',
			{ action: 'elementFocus' },
			' goes to the chosen element, or back to the player.'
		],
		prepare: elements
	},
	{
		id: 'element-axes',
		title: 'Where things are',
		targets: ['view'],
		text: [
			'In metres from the player’s feet: X is right, Y is up, and ahead is a Z below 0. X −4, Y 2, Z −10 is four to the left, two up and ten ahead.'
		],
		prepare: elements
	},
	{
		id: 'element-room',
		title: 'How big the stage is',
		targets: ['view'],
		text: [
			'Keep 1.5 m to each side and 3 m up free for the notes. Most stages reach about 25 m to each side, 15 m up and 90 m ahead.'
		],
		prepare: elements
	},
	{
		id: basicShowStep,
		title: 'Start with a basic show',
		targets: ['basic-show'],
		text: [
			'“Generate” writes a first show for your song. Press it again until you like one, then change it.'
		],
		prepare: elements
	},
	{
		id: 'element-add',
		title: 'Add an element',
		targets: ['element-tools', 'view'],
		text: [
			'Press “Add an element” ',
			{ action: 'elementAdd' },
			' and click a picture. “Line” is a good start.'
		],
		prepare: elements,
		watch: addedElement
	},
	{
		id: 'element-handles',
		title: 'Put it in its place',
		targets: ['element-bar', 'view'],
		text: [
			'Pull an arrow to move it. “Turn” and “Scale” work alike. Shift goes slowly, Ctrl in steps, and “Place” takes exact numbers.'
		],
		prepare: elements,
		watch: changedShow,
		lingerMilliseconds: 4000
	},
	{
		id: 'element-looks',
		title: 'How it looks',
		targets: ['element-bar'],
		text: [
			'“Colours” also lets it follow the lamps of the stage. “Copies” mirrors it or repeats it in a row or ring. “Motion” makes it spin, sway or float.'
		],
		prepare: elements
	},
	{
		id: 'element-time',
		title: 'Go to a later moment',
		targets: ['timeline', 'view'],
		text: [
			'Go to where something should happen: press ',
			{ action: 'stepForward' },
			' a few times, or drag the ruler of the timeline.'
		],
		prepare: elements,
		watch: movedWhilePaused
	},
	{
		id: 'element-cue',
		title: 'Set a cue',
		targets: ['element-bar', 'view'],
		text: [
			'Move the element or change its colour, then press “Set a cue” ',
			{ action: 'elementCue' },
			'. Before the cue it stays as it was.'
		],
		prepare: elements,
		watch: setCue,
		lingerMilliseconds: 2500
	},
	{
		id: 'element-timeline',
		title: 'The cue in the timeline',
		targets: ['timeline'],
		text: [
			'The block is the cue, from setting off to arriving. Drag it to another beat, or click it to change it.'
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
			' and play ',
			{ action: 'play' },
			'. Pause when you have seen it.'
		],
		prepare: elements,
		watch: playedAndPaused
	},
	{
		id: 'element-light',
		title: 'Appear and disappear',
		targets: ['element-bar', 'element-tools'],
		text: [
			'“Appear” and “Vanish” work from the cursor on. “Hide the stage” leaves only your elements, until you show it again.'
		],
		prepare: elements
	},
	{
		id: 'element-tree',
		title: 'Keep the overview',
		targets: ['panels'],
		text: [
			'All your elements are here. Choose several with Shift and press ',
			{ action: 'elementGroup' },
			' to group them. Have fun!'
		],
		prepare: elements
	}
];
