import { beatmapOf, down, every, left, note, right, run, up } from '../notation.ts';
import { flows, noClashes } from '../rules/swings.ts';
import { fillsBars, hasArrows, onAnySound } from '../rules/rhythm.ts';
import { CutDirection } from '#lib/level/index.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 16 };
const beats = every(1, section.first, section.end);
const turns = [down, down, up, up];
const slants = [CutDirection.downRight, CutDirection.downLeft, CutDirection.upLeft];

export const flow: Lesson = {
	id: 'flow',
	title: 'Swing there and back',
	summary:
		'The arrow on a note tells the player which way to swing. Good arrows keep the arms moving.',
	about:
		'The arrow on a note shows which way to cut it. After a cut down your saber is at the bottom, so the easiest next cut goes back up. If the next arrow points down again, you have to lift your arm first, and that feels clumsy. Mappers call it flow when each swing leads into the next one.',
	clip: 'Follow just one colour. It goes down, up, down, up, and the arm never has to stop.',
	task: 'Every arrow here points down, so your arms have to reset after each cut. Turn some of the arrows around until each hand swings down, then up, then down again.',
	controls: ['Click a note to select it, then pick a new direction for it below.'],
	hint: 'Look at one colour at a time and forget about the other. Every second note of that colour should point up.',
	song: 'pulse',
	mode: 'notes',
	tools: ['left', 'right'],
	hasDirections: true,
	joins: false,
	snap: 2,
	direction: down,
	start: () => beatmapOf({ notes: run(beats, [right, left], [down]) }),
	solution: () => beatmapOf({ notes: run(beats, [right, left], turns) }),
	example: () =>
		beatmapOf({
			notes: beats.map((beat, index) => {
				const color = [right, left][index % 2];
				const direction = [slants[0], slants[1], slants[2], CutDirection.upRight][index % 4];
				return note(beat, color, 1 + color, 0, direction);
			})
		}),
	rules: [flows, noClashes, hasArrows(10), fillsBars(section, 3), onAnySound]
};
