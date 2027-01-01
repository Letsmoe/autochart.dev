/** The tour about keeping notes as a pattern and using patterns again. */
import type { TourStep } from './steps';
import { movedWhilePaused, placedSomething, selectedSeveral } from './watches';

const notes = { tab: 'edit', mode: 'notes' } as const;

export const patternSteps: TourStep[] = [
	{
		id: 'pattern-select',
		title: 'Notes that belong together',
		targets: ['timeline', 'selection-menu'],
		text: [
			'A pattern is a small group of notes that feels good to play. Mappers use the same ones again and again, and you can keep yours. Drag a box around a few notes in the timeline.'
		],
		prepare: notes,
		watch: selectedSeveral,
		lingerMilliseconds: 2000
	},
	{
		id: 'pattern-save',
		title: 'Keep it',
		targets: ['selection-menu', 'timeline', 'view'],
		text: [
			'Press the bookmark in the bar above your notes and give the pattern a name. From now on you find it in all your levels.'
		],
		prepare: notes
	},
	{
		id: 'pattern-place',
		title: 'Find an empty spot',
		targets: ['timeline', 'view'],
		text: [
			'Go to a beat without notes, with the ruler of the timeline or the mouse wheel. In the practice level, the notes stop after beat 36. A pattern goes in where the cursor is.'
		],
		prepare: { ...notes, clearSelection: true },
		watch: movedWhilePaused,
		lingerMilliseconds: 5000
	},
	{
		id: 'pattern-insert',
		title: 'Put one in',
		targets: ['patterns', 'timeline'],
		isBesideFirst: true,
		text: [
			'Under “Patterns” are yours, and “Starters” has some to begin with. Press “Insert” on one of them, or drag it into the timeline.'
		],
		prepare: { ...notes, clearSelection: true },
		watch: placedSomething,
		lingerMilliseconds: 3000
	},
	{
		id: 'pattern-mirror',
		title: 'The same, but different',
		targets: ['patterns', 'timeline'],
		isBesideFirst: true,
		text: [
			'Turn on “Mirrored” and insert it once more, a bit later. The hands swap sides, so the player does something new while your level still feels like one piece.'
		],
		prepare: { ...notes, clearSelection: true },
		watch: placedSomething,
		lingerMilliseconds: 3000
	},
	{
		id: 'pattern-others',
		title: 'Borrow from others',
		targets: ['patterns'],
		text: [
			'“By others” shows patterns that other mappers shared. The workshop plays them for you before you take one. A pattern still has to fit the sound, so listen first.'
		],
		prepare: notes
	}
];
