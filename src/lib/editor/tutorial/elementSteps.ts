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
			'Light elements are glowing shapes that you put around the lane, such as lines, rings and stars. They can appear, move and change colour with the song. This tour builds one with you.'
		],
		prepare: elements
	},
	{
		id: 'element-look',
		title: 'Look around',
		targets: ['view'],
		text: [
			'Drag to turn the view around the point under the pointer, or around the chosen element. Drag with the right button to slide, and turn the wheel to get closer. ',
			{ action: 'elementFocus' },
			' brings you to the chosen element, or back to the player’s place.'
		],
		prepare: elements
	},
	{
		id: 'element-axes',
		title: 'Where things are',
		targets: ['view'],
		text: [
			'Places are in metres, counted from the floor between the player’s feet. X goes to the right, Y goes up, and Z comes towards the player, so everything ahead has a Z below 0. X −4, Y 2, Z −10 is four metres to the left, two up and ten ahead.'
		],
		prepare: elements
	},
	{
		id: 'element-room',
		title: 'How big the stage is',
		targets: ['view'],
		text: [
			'The platform is 3 m wide and 2 m deep. Notes need the space up to 1.5 m to each side and 3 m up, so keep that free. Most stages begin 2 to 3 m beside the middle and reach about 25 m to each side, 15 m up and 90 m ahead. While the stage is hidden and the song is paused, the squares on the floor are 2 m wide.'
		],
		prepare: elements
	},
	{
		id: basicShowStep,
		title: 'Start with a basic show',
		targets: ['basic-show'],
		text: [
			'“Generate” writes a first show for your song: lines, rings and frames that move with it. Press it again until you like one, then change it like anything you build yourself.'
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
			' and click a picture. “Line” is a good start. Pieces are for building your own figures, ready shapes look good at once, and ready choreographies already move.'
		],
		prepare: elements,
		watch: addedElement
	},
	{
		id: 'element-handles',
		title: 'Put it in its place',
		targets: ['element-bar', 'view'],
		text: [
			'The bar belongs to what is chosen. With “Move”, pull an arrow of the element; “Turn” and “Scale” work alike. Hold Shift to go slowly and exactly, or Ctrl to go in steps. While you pull, you see the numbers. To line things up exactly, type them in under “Place”.'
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
			'“Colours” sets colour and brightness, and which lamps of the stage it follows. “Copies” repeats it on both sides, in a row or in a ring. “Motion” lets it spin, sway or float through the whole song.'
		],
		prepare: elements
	},
	{
		id: 'element-time',
		title: 'Go to a later moment',
		targets: ['timeline', 'view'],
		text: [
			'So far it looks the same through the whole song. To change that, first go to where something should happen: press ',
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
			'A cue says: at this moment, look like this. Move the element somewhere else or change its colour, then press “Set a cue” ',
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
			'The block in the row of your element is the cue. Where it begins, the element sets off, and where it ends, it has arrived. Drag it to another beat, or click it to change how long it takes and how it moves, or to repeat it.'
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
			'. Your element moves by itself. Pause when you have seen it.'
		],
		prepare: elements,
		watch: playedAndPaused
	},
	{
		id: 'element-light',
		title: 'Appear and disappear',
		targets: ['element-bar', 'element-tools'],
		text: [
			'“Appear” lights the element up from the cursor on, and “Vanish” puts it out. “Hide the stage” leaves only your elements in the dark, until you show the stage again at a later moment.'
		],
		prepare: elements
	},
	{
		id: 'element-tree',
		title: 'Keep the overview',
		targets: ['panels'],
		text: [
			'All your elements are listed here; point at one to see where it is. Choose several with Shift and press ',
			{ action: 'elementGroup' },
			' to group them: a group moves, lights up and gets cues as one. Have fun!'
		],
		prepare: elements
	}
];
