import { beatmapOf, bomb, down, every, left, right, run, up, wall } from '../notation.ts';
import { flows, noClashes } from '../rules/swings.ts';
import {
	atLeast,
	bombsClearOfSwings,
	leavesRoom,
	notesWithinReach,
	wallsMakeYouMove
} from '../rules/obstacles.ts';
import { fillsBars } from '../rules/rhythm.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 20 };
const notes = () => run(every(2, 4, 20), [right, left], [down, down, up, up]);

export const wallsAndBombs: Lesson = {
	id: 'walls-and-bombs',
	title: 'Walls with a reason',
	summary: 'Walls move the whole body, bombs guide the sabers. Both have to be fair.',
	about:
		'This is a wall, and the player has to get out of its way. This is a bomb, and a saber should never touch it. Walls get the whole body moving instead of only the arms, and bombs tell the sabers where not to go. Both are fair when the player sees them coming and can still reach every note.',
	clip: 'Each wall asks for one step to the side, and there is always enough time to take it.',
	task: 'Two things are unfair here: one wall has a note stuck inside it, and one bomb is right where a saber swings. Fix both. Your level should end up with at least two walls and one bomb, and a wall that makes the player step aside.',
	controls: [
		'Pick the wall below and click a bottom cell to put one there. Bombs work the same way.',
		'Right-click a wall or a bomb to remove it. The notes can stay as they are.'
	],
	hint: 'The player stands in the middle, so a wall in column 2 or 3 makes them move. Put it between two notes, and not in front of the next one.',
	song: 'corridor',
	mode: 'notes',
	tools: ['bomb', 'wall'],
	hasDirections: false,
	joins: false,
	snap: 2,
	direction: 8,
	start: () => beatmapOf({ notes: notes(), walls: [wall(8, 2)], bombs: [bomb(16.5, 2, 1)] }),
	solution: () =>
		beatmapOf({
			notes: notes(),
			walls: [wall(11, 1), wall(19, 2)],
			bombs: [bomb(16.5, 0, 2)]
		}),
	example: () =>
		beatmapOf({
			notes: notes().map((item) => ({ ...item, x: 1 + item.color })),
			walls: [wall(9, 2), wall(13, 0)],
			bombs: [bomb(7, 0, 0), bomb(15, 3, 0)]
		}),
	rules: [
		bombsClearOfSwings,
		leavesRoom,
		notesWithinReach,
		wallsMakeYouMove,
		atLeast(2, 1),
		fillsBars(section, 2),
		flows,
		noClashes
	]
};
