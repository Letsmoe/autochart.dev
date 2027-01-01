/** The tour about selecting, and about changing everything selected at once. */
import type { TourStep } from './steps';
import { changedObjects, changedSelection, selectedSeveral } from './watches';

const notes = { tab: 'edit', mode: 'notes' } as const;

export const selectionSteps: TourStep[] = [
	{
		id: 'selection-box',
		title: 'Catch them in a box',
		targets: ['timeline', 'view'],
		text: [
			'Drag a box around some notes in the timeline. What is selected gets a white rim, in the timeline and in the view.'
		],
		prepare: { ...notes, clearSelection: true },
		watch: selectedSeveral,
		lingerMilliseconds: 2500
	},
	{
		id: 'selection-single',
		title: 'One more, or only one',
		targets: ['timeline', 'view'],
		text: [
			'Hold Shift or Ctrl and click a note to add it, or to take it out again. A click on a note in the view selects only that one and lets go of all the others.'
		],
		prepare: notes,
		watch: changedSelection
	},
	{
		id: 'selection-beats',
		title: 'A whole part of the song',
		targets: ['select-beats', 'timeline'],
		text: [
			'Press ',
			{ action: 'selectBeats' },
			' and type which beats you want: 8-16 for a part, or +8 for the next eight beats. ',
			{ action: 'selectAll' },
			' selects everything, or everything inside the marked span.'
		],
		prepare: notes,
		watch: changedSelection
	},
	{
		id: 'selection-move',
		title: 'Move them together',
		targets: ['timeline', 'selection-menu', 'view'],
		isBesideFirst: true,
		text: [
			'Drag one of the selected notes and the rest comes along. With the keys, Shift and the arrows move them to another column or row, and ',
			{ action: 'moveEarlier' },
			' and ',
			{ action: 'moveLater' },
			' to another beat.'
		],
		prepare: notes,
		watch: changedObjects
	},
	{
		id: 'selection-mirror',
		title: 'The same, the other way round',
		targets: ['timeline', 'selection-menu', 'view'],
		isBesideFirst: true,
		text: [
			'Mirror ',
			{ action: 'mirror' },
			' swaps left and right, and ',
			{ action: 'flip' },
			' swaps top and bottom. ',
			{ action: 'swapColors' },
			' only gives the notes to the other hand. Great for a second chorus that shouldn’t feel like a copy.'
		],
		prepare: notes,
		watch: changedObjects
	},
	{
		id: 'selection-values',
		title: 'Exact numbers',
		targets: ['timeline', 'selection-menu'],
		text: [
			'“Values” in the bar shows the numbers behind the notes: beat, column, row, angle and more. What you type there counts for all that is selected. “Mixed” means that they are different right now.'
		],
		prepare: notes
	},
	{
		id: 'selection-color',
		title: 'A colour of their own',
		targets: ['selection-menu', 'timeline'],
		text: [
			'With the palette, notes and walls get any colour you like. Players see it with the mod Chroma; without it, the usual colours are there. Keep it clear which hand a note is for.'
		],
		prepare: notes
	},
	{
		id: 'selection-copy',
		title: 'Use it again',
		targets: ['timeline', 'view'],
		text: [
			'Copy with ',
			{ action: 'copy' },
			', point at a later beat in the timeline and paste with ',
			{ action: 'paste' },
			'. It goes in right under the pointer. If the pointer is somewhere else, it goes in at the cursor.'
		],
		prepare: notes,
		watch: changedObjects
	},
	{
		id: 'selection-menu-open',
		title: 'Everything in one menu',
		targets: ['timeline'],
		text: [
			'You don’t need to remember any of these keys. Right-click a selected note and you find all of it in a menu, with the keys beside it. From there you can also select everything before or after that beat.'
		],
		prepare: notes
	},
	{
		id: 'selection-regenerate',
		title: 'Get a new idea',
		targets: ['timeline', 'selection-menu'],
		text: [
			'“Regenerate” ',
			{ action: 'regenerate' },
			' writes the selected part anew, in the style of the notes around it. “Continue from here” ',
			{ action: 'continue' },
			' writes everything after the selection. Your other notes stay as they are.'
		],
		prepare: notes
	}
];
