import { beatmapOf, every, left, note, right, run } from '../notation.ts';
import { keepsBusy, rests, unhurried } from '../rules/breathing.ts';
import type { Lesson } from './lesson.ts';

const opening = { first: 4, end: 12 };
const calm = { first: 12, end: 20 };
const finale = { first: 20, end: 28 };

export const breathingRoom: Lesson = {
	id: 'breathing-room',
	title: 'Let them breathe',
	summary: 'Quiet music wants fewer notes. The break makes the loud part feel even bigger.',
	about:
		'More notes do not make a better level. When the music gets quiet, the player expects a rest, and a few calm notes are enough. This is also why the loud part feels so strong when it comes back: you had a moment to breathe before it.',
	clip: 'Notice how little happens in the quiet part, and how big the music feels when it returns.',
	task: 'This level never stops, and that gets tiring fast. Take notes away until the loud parts have 5 to 10 notes each and the quiet part in the middle has 3 at most.',
	controls: ['Drag a box around notes in the timeline, then press Delete to remove them.'],
	hint: 'The quiet part goes from beat 12 to beat 20, so start there and keep up to three notes. In the loud parts, one note per beat is plenty.',
	song: 'breathe',
	mode: 'notes',
	tools: ['left', 'right'],
	hasDirections: false,
	joins: false,
	snap: 2,
	direction: 8,
	start: () => beatmapOf({ notes: run(every(0.5, 4, 28), [right, left]) }),
	solution: () =>
		beatmapOf({
			notes: run([...every(1, 4, 12), 12, 16, ...every(1, 20, 28)], [right, left])
		}),
	example: () =>
		beatmapOf({
			notes: [
				...every(1, 4, 12).map((beat) => note(beat, right, 2, 0)),
				note(12, left, 1, 1),
				note(16, right, 2, 1),
				...every(2, 20, 28).flatMap((beat) => [note(beat, left, 1, 0), note(beat, right, 2, 0)])
			]
		}),
	rules: [keepsBusy(opening, 5, 10), rests(calm, 3), keepsBusy(finale, 5, 10), unhurried(0.25)]
};
