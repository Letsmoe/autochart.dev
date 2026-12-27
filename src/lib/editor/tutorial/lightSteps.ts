/** The tour about the lights of the stage. */
import type { TourStep } from './steps';
import {
	choseAnotherBrush,
	markedSpan,
	placedLight,
	playedAndPaused,
	pointedAtTwoLights,
	selectedSeveral
} from './watches';

const lights = { tab: 'edit', mode: 'lights' } as const;

export const lightSteps: TourStep[] = [
	{
		id: 'light-rows',
		title: 'The lights of the stage',
		targets: ['timeline', 'view'],
		text: ['Each row is one set of lamps. Point at a few names on the left to see which.'],
		prepare: { ...lights, clearSelection: true },
		watch: pointedAtTwoLights,
		lingerMilliseconds: 2500
	},
	{
		id: 'light-brush',
		title: 'Choose a light',
		targets: ['light-brush'],
		text: ['What you place next looks like this. Choose another one.'],
		prepare: lights,
		watch: choseAnotherBrush
	},
	{
		id: 'light-place',
		title: 'Place it in the song',
		targets: ['timeline', 'view'],
		text: [
			'Click an empty spot in a row. It lasts until the next light in that row. Right-click deletes.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: placedLight
	},
	{
		id: 'light-values',
		title: 'Movement and second colours',
		targets: ['timeline', 'panels'],
		text: [
			'Some stages also have rows that move rings and lasers. “Second colours” switches the stage to its other two colours and back.'
		],
		prepare: lights
	},
	{
		id: 'light-select',
		title: 'Change many at once',
		targets: ['timeline', 'selection-menu'],
		text: [
			'Drag a box over several lights to change them together. “Regenerate” ',
			{ action: 'regenerate' },
			' rewrites this part.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: selectedSeveral,
		lingerMilliseconds: 5000
	},
	{
		id: 'light-effect',
		title: 'Effects over a part of the song',
		targets: ['light-effect', 'timeline'],
		text: ['Shift-drag the ruler to mark a part, then choose an effect and press “Apply effect”.'],
		prepare: { ...lights, clearSelection: true },
		watch: markedSpan,
		lingerMilliseconds: 6000
	},
	{
		id: 'light-play',
		title: 'Watch it',
		targets: ['view', 'playback'],
		text: ['Play ', { action: 'play' }, ' to see your lights, then pause.'],
		prepare: { ...lights, clearSelection: true },
		watch: playedAndPaused
	}
];
