/** The tour about everything that flies at the player. */
import type { TourStep } from './steps';
import { changedObjects, joinedNotes, placedSomething } from './watches';

const placing = { tab: 'edit', mode: 'notes', placing: true } as const;

export const noteSteps: TourStep[] = [
	{
		id: 'note-move',
		title: 'Grab a note',
		targets: ['view', 'timeline'],
		text: [
			'Go to a beat with a note and drag it to another square. A see-through copy shows where it will land. In the timeline you can drag it too: sideways to another beat, up and down to another column.'
		],
		prepare: placing,
		watch: changedObjects
	},
	{
		id: 'note-turn',
		title: 'Turn it',
		targets: ['view', 'direction'],
		isBesideFirst: true,
		text: [
			'Hold Alt and drag from the note to where the cut should go. With Ctrl as well you get any angle, not only the eight arrows. Or press ',
			{ action: 'directionTurnLeft' },
			' and ',
			{ action: 'directionTurnRight' },
			' for 15° at a time, and hold Shift with them for a single degree.'
		],
		prepare: placing,
		watch: changedObjects,
		lingerMilliseconds: 3000
	},
	{
		id: 'note-flow',
		title: 'Why did the others turn too?',
		targets: ['view', 'timeline'],
		text: [
			'After a cut down, the hand is at the bottom and has to cut up next. If your change would make it cut the same way twice, the editor turns the notes before or after it as well and tells you how many. Undo ',
			{ action: 'undo' },
			' takes all of it back.'
		],
		prepare: placing
	},
	{
		id: 'note-quick',
		title: 'Without dragging',
		targets: ['view', 'timeline'],
		text: [
			'Point at a note and press ',
			{ action: 'toColumn1' },
			' to ',
			{ action: 'toColumn4' },
			' to send it to that column. Click it with the middle button to give it to the other hand. Alt and the mouse wheel turn it. Try one of them.'
		],
		prepare: placing,
		watch: changedObjects
	},
	{
		id: 'note-bomb',
		title: 'Bombs',
		targets: ['view', 'tools'],
		isBesideFirst: true,
		text: [
			'Choose “Bomb” ',
			{ action: 'toolBomb' },
			' and click a square. The sabers must not touch it, so bombs are good for leading the hands somewhere. Leave room around the notes just before and after it.'
		],
		prepare: placing,
		watch: placedSomething
	},
	{
		id: 'note-wall',
		title: 'Walls',
		targets: ['view', 'tools'],
		isBesideFirst: true,
		text: [
			'Choose “Wall” ',
			{ action: 'toolWall' },
			' and drag across the squares it should cover. From the lowest row it stands on the floor, and from higher up the player ducks under it. Alt and the mouse wheel make it longer. Never block both middle columns at head height for long.'
		],
		prepare: placing,
		watch: placedSomething
	},
	{
		id: 'note-arc',
		title: 'Arcs',
		targets: ['timeline', 'selection-menu', 'view'],
		isBesideFirst: true,
		text: [
			'An arc is a glowing line that the saber follows from one note to the next. Click a note in the timeline, hold Shift and click a later one of the same colour. Then press ',
			{ action: 'arc' },
			'.'
		],
		prepare: { ...placing, clearSelection: true },
		watch: joinedNotes,
		lingerMilliseconds: 3000
	},
	{
		id: 'note-chain',
		title: 'Chains',
		targets: ['timeline', 'selection-menu', 'view'],
		isBesideFirst: true,
		text: [
			'A chain is one note with a tail of thin slices, all cut in a single swing. Select one note with an arrow and press ',
			{ action: 'chain' },
			'. Under “Values” you set where the tail ends and how many slices it has.'
		],
		prepare: { ...placing, clearSelection: true },
		watch: joinedNotes,
		lingerMilliseconds: 3000
	}
];
