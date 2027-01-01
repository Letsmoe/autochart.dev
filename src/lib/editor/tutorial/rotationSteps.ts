/** The tour about difficulties that turn the player. */
import type { TourStep } from './steps';
import { changedSelection, openedRotating, placedSomething, turnedLane } from './watches';

const placing = { tab: 'edit', mode: 'notes', placing: true } as const;

export const rotationSteps: TourStep[] = [
	{
		id: 'rotation-add',
		title: 'Notes from all sides',
		targets: ['add-difficulties', 'view'],
		isBesideFirst: true,
		text: [
			'In a 360° level the player turns around, and in a 90° level they look a little to each side. Both are difficulties of their own. Under “Add difficulties” set “Kind” to 360°, “Notes” to a copy of one you have, and press “Add”.'
		],
		prepare: { tab: 'difficulty', mode: 'notes' },
		watch: openedRotating,
		lingerMilliseconds: 2500
	},
	{
		id: 'rotation-lane',
		title: 'Turn the lane',
		targets: ['lane', 'view'],
		text: [
			'This is where new notes come from. Turn it with the two arrows, or with ',
			{ action: 'laneLeft' },
			' and ',
			{ action: 'laneRight' },
			'. Each press is 15°, and a click on the number goes back to 0°.'
		],
		prepare: placing,
		watch: turnedLane
	},
	{
		id: 'rotation-place',
		title: 'Place a note there',
		targets: ['view', 'lane'],
		text: [
			'Now place a note as always. The player turns to it, and a mark in the timeline shows the new side. All notes of one beat come from the same side, so placing one at a beat with others turns those too.'
		],
		prepare: placing,
		watch: placedSomething
	},
	{
		id: 'rotation-selection',
		title: 'Turn what is there',
		targets: ['timeline', 'selection-menu', 'view'],
		isBesideFirst: true,
		text: [
			'Select some notes and press ',
			{ action: 'selectionLaneLeft' },
			' or ',
			{ action: 'selectionLaneRight' },
			' to let them come from farther left or right. The notes after them stay where they were.'
		],
		prepare: { ...placing, clearSelection: true },
		watch: changedSelection,
		lingerMilliseconds: 7000
	},
	{
		id: 'rotation-play',
		title: 'Be kind to the neck',
		targets: ['lane', 'view', 'playback'],
		text: [
			'Turn in small steps and give the player time for big ones. Go back the other way now and then, or the cable of the headset winds up. A 90° level never turns more than 45° to a side.'
		],
		prepare: placing
	}
];
