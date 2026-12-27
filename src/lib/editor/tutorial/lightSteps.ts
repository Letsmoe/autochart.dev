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
		text: [
			'Every stage has its own lamps, and each row here is one set of them. Point at a few names on the left: those lamps shine alone in the 3D view, so you see which ones they are.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: pointedAtTwoLights,
		lingerMilliseconds: 2500
	},
	{
		id: 'light-brush',
		title: 'Choose a light',
		targets: ['light-brush'],
		text: [
			'What you place next has this colour, kind and brightness. “On” stays lit, “Flash” starts bright and settles, “Fade out” goes dark by itself, “Blend from before” changes over from the light before it, and “Off” puts the lamps out. Choose another one.'
		],
		prepare: lights,
		watch: choseAnotherBrush
	},
	{
		id: 'light-place',
		title: 'Place it in the song',
		targets: ['timeline', 'view'],
		text: [
			'Click an empty spot in a row. From that moment on the lamps look like that, until the next light in the same row. A right-click deletes a light.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: placedLight
	},
	{
		id: 'light-values',
		title: 'Movement and second colours',
		targets: ['timeline', 'panels'],
		text: [
			'Some stages also have rows with numbers. “Ring spin” and “Ring zoom” give the rings a push, and “laser speed” says how fast the lasers sway. “Second colours” switches the whole stage to its other two colours, and back again.'
		],
		prepare: lights
	},
	{
		id: 'light-select',
		title: 'Change many at once',
		targets: ['timeline', 'selection-menu'],
		text: [
			'Drag a box over several lights. The bar that appears changes their colour and kind, mirrors, copies or deletes them. “Regenerate” ',
			{ action: 'regenerate' },
			' has this part made anew for you.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: selectedSeveral,
		lingerMilliseconds: 5000
	},
	{
		id: 'light-effect',
		title: 'Effects over a part of the song',
		targets: ['light-effect', 'timeline'],
		text: [
			'Hold Shift and drag over the ruler at the top of the timeline to mark a part. Then choose an effect and press “Apply effect”: it fills the part with lights in the rows you ticked. “Every” is how often it repeats.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: markedSpan,
		lingerMilliseconds: 6000
	},
	{
		id: 'light-play',
		title: 'Watch it',
		targets: ['view', 'playback'],
		text: [
			'Play ',
			{ action: 'play' },
			' to see your lights with the song, and pause when you have seen enough. For shapes of light of your own, open Elements.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: playedAndPaused
	}
];
