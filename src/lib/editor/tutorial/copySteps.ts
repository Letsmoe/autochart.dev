/** The tour that turns one light element into many that move. */
import type { TourStep } from './steps';
import {
	choseElement,
	mirroredElement,
	movingElement,
	playedAndPaused,
	repeatedElement
} from './watches';

const elements = { tab: 'elements' } as const;

export const copySteps: TourStep[] = [
	{
		id: 'copy-choose',
		title: 'It starts with one element',
		targets: ['view', 'panels'],
		text: [
			'We will turn a single glowing line into something much bigger, and you never have to place a second one. Click an element, or its name in the list. If there is none yet, add a line first with ',
			{ action: 'elementAdd' },
			'.'
		],
		prepare: elements,
		watch: choseElement
	},
	{
		id: 'copy-sides',
		title: 'On both sides',
		targets: ['view', 'element-bar'],
		text: [
			'Most stages look the same on the left and on the right, because that feels calm to play in. Open “Copies” and set “Sides” to “Both, colours swapped”. Now one side is red and the other blue.'
		],
		prepare: elements,
		watch: mirroredElement,
		lingerMilliseconds: 3000
	},
	{
		id: 'copy-row',
		title: 'Many out of one',
		targets: ['view', 'element-bar'],
		text: [
			'Below that, “Copies” repeats the line. A row makes a tunnel along the lane, a ring goes around a point, and a fan spreads out. Choose one and play with the sliders, you can always undo it.'
		],
		prepare: elements,
		watch: repeatedElement,
		lingerMilliseconds: 9000
	},
	{
		id: 'copy-motion',
		title: 'Make it move',
		targets: ['view', 'element-bar'],
		text: [
			'“Motion” keeps an element moving through the whole song. Spin turns it, sway swings it back and forth, and float lifts it up and down. The speed is counted in beats, so it always fits the music.'
		],
		prepare: elements,
		watch: movingElement,
		lingerMilliseconds: 6000
	},
	{
		id: 'copy-play',
		title: 'Look what you made',
		targets: ['view', 'playback'],
		text: [
			'Press play ',
			{ action: 'play' },
			' and enjoy it for a moment, then pause. All of this is still one element, so if you change its colour, every copy changes with it.'
		],
		prepare: elements,
		watch: playedAndPaused
	}
];
