import { any, beatmapOf, every, left, note, right, run } from '../notation.ts';
import { fillsBars, onDrums } from '../rules/rhythm.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 20 };

export const onTheBeat: Lesson = {
	id: 'on-the-beat',
	title: 'Hit the beat',
	summary: 'This is a note. Put it on a drum hit, and the player plays the drums.',
	about:
		'This is a note, and the player cuts it with a saber. When a note arrives together with a drum hit, it feels like your own cut made that sound. That is what makes a level fun, and why mappers listen first and place notes second.',
	clip: 'Listen to the drums and watch the cuts. Each one lands on a hit.',
	task: 'Somebody started this level, but three of the notes miss the drums. Move them onto a drum hit, then keep going until all four bars have at least three notes.',
	controls: [
		'Click a cell to place a note, and right-click a note to remove it.',
		'Scroll to move through the song. The dots above the timeline show you each drum hit.'
	],
	hint: 'The drums hit on every whole beat. Look for notes that sit between two dots, those are the ones to move.',
	song: 'pulse',
	mode: 'notes',
	tools: ['left', 'right'],
	hasDirections: false,
	joins: false,
	snap: 2,
	direction: any,
	start: () =>
		beatmapOf({
			notes: [
				note(4, right, 2, 0),
				note(5, left, 1, 0),
				note(6.5, right, 2, 0),
				note(7.5, left, 1, 0),
				note(8, right, 2, 0),
				note(9.5, left, 1, 0)
			]
		}),
	solution: () => beatmapOf({ notes: run(every(1, 4, 20), [right, left]) }),
	example: () =>
		beatmapOf({
			notes: every(2, 4, 20).flatMap((beat) => [
				note(beat, left, 1, 0),
				note(beat, right, 2, 0),
				note(beat + 1, right, 3, 1)
			])
		}),
	rules: [onDrums, fillsBars(section, 3)]
};
