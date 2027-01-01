/** The tour about the lights of the stage. */
import type { TourStep } from './steps';
import {
	changedLights,
	choseAnotherBrush,
	placedLight,
	playedAndPaused,
	pointedAtTwoLights,
	selectedSeveral,
	tiedSides
} from './watches';

const lights = { tab: 'edit', mode: 'lights' } as const;

export const lightSteps: TourStep[] = [
	{
		id: 'light-rows',
		title: 'One row, one group of lamps',
		targets: ['timeline', 'view'],
		text: [
			'A stage has several groups of lamps, and each row in the timeline is one of them. Point at a name on the left and those lamps light up in the view. Try two of them, so you know what you are working with.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: pointedAtTwoLights,
		lingerMilliseconds: 2500
	},
	{
		id: 'light-brush',
		title: 'What should the light do?',
		targets: ['light-brush'],
		text: [
			'Choose a colour and what the light does. “On” stays lit. “Flash” starts bright and calms down. “Fade out” goes dark by itself, which is great for a single drum hit. “Blend” changes slowly from the light before it. Choose another one now.'
		],
		prepare: lights,
		watch: choseAnotherBrush
	},
	{
		id: 'light-place',
		title: 'Put it on a sound',
		targets: ['timeline', 'light-brush', 'view'],
		isBesideFirst: true,
		text: [
			'Click in a row right where you hear something, such as a drum in the blue wave. The light stays until the next one in the same row, so place an “Off” where it should end. Right-click a light to delete it.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: placedLight
	},
	{
		id: 'light-draw',
		title: 'Draw a whole row',
		targets: ['timeline', 'light-brush', 'view'],
		isBesideFirst: true,
		text: [
			'Hold Alt and drag along a row: you get a light on every line of the grid. Alt and the mouse wheel over a light make it brighter or darker, and over a laser speed faster or slower.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: placedLight
	},
	{
		id: 'light-sides',
		title: 'Left and right as one',
		targets: ['light-rows', 'timeline'],
		text: [
			'With the two mirrored shapes, or ',
			{ action: 'tieSides' },
			', whatever you do to a light on the left also happens on the right. The eye next to it hides rows you don’t need right now.'
		],
		prepare: lights,
		watch: tiedSides
	},
	{
		id: 'light-values',
		title: 'Rows that move things',
		targets: ['panels', 'timeline'],
		isBesideFirst: true,
		text: [
			'“Ring spin” and the laser speeds don’t shine, they make parts of the stage move. A higher laser speed turns the lasers faster, so use it when the song gets faster too. “Second colours” swaps both colours at once, for example for the chorus.'
		],
		prepare: lights
	},
	{
		id: 'light-select',
		title: 'Use good parts again',
		targets: ['timeline', 'selection-menu'],
		text: [
			'Drag a box around some lights. You can give all of them another colour, or copy ',
			{ action: 'copy' },
			' and paste ',
			{ action: 'paste' },
			' them where the pointer is. No idea for a part? “Regenerate” ',
			{ action: 'regenerate' },
			' writes new lights for it.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: selectedSeveral,
		lingerMilliseconds: 7000
	},
	{
		id: 'light-effect',
		title: 'Fill a whole part quickly',
		targets: ['light-effect', 'timeline'],
		text: [
			'Hold Shift and drag over the beat numbers to mark a part. “Pulse” lights up and fades on every step, “Wave” runs from group to group, and “Rainbow” goes through the colours. “Every” is the time between two steps. Press “Apply effect” to place them.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: changedLights,
		lingerMilliseconds: 4000
	},
	{
		id: 'light-play',
		title: 'Does it fit the song?',
		targets: ['view', 'playback'],
		text: [
			'Press play ',
			{ action: 'play' },
			' and look at the big moments. If the lights are bright all the time, nothing stands out any more, so leave the quiet parts almost dark. Pause when you have seen enough.'
		],
		prepare: { ...lights, clearSelection: true },
		watch: playedAndPaused
	}
];
