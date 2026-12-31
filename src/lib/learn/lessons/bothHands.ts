import { beatmapOf, down, every, left, note, right, run, up } from '../notation.ts';
import { crossesOver, flows, noClashes, noCrossedPairs } from '../rules/swings.ts';
import { eachHandHits, fillsBars, onAnySound } from '../rules/rhythm.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 20 };
const lastHalf = { first: 12, end: 20 };
const turns = [down, down, up, up];
const given = () => run(every(1, 4, 12), [right, left], turns);

/** The last two bars, with each hand once on the other side. */
const answer = () =>
	run(every(1, 12, 20), [right, left], turns).map((item, index) => {
		if (index === 3) {
			return { ...item, x: 2 };
		}
		return item;
	});

export const bothHands: Lesson = {
	id: 'both-hands',
	title: 'Two hands, one dance',
	summary:
		'Red is your left hand and blue is your right. Let them take turns, and sometimes cross.',
	about:
		'Red notes belong to the left hand, blue notes to the right. When the hands take turns, playing starts to feel like dancing. A note on the other hand’s side makes the player reach across, which is called a crossover. It is a nice surprise, as long as only one hand crosses at a time.',
	clip: 'Watch the hands take turns. Now and then one of them reaches over to the other side.',
	task: 'The first two bars are done for you. Finish bars 3 and 4 with both hands, and add at least one crossover: a red note on the right side, or a blue one on the left.',
	controls: [
		'Pick red or blue below, then click a cell to place a note.',
		'Drag while you place it to aim the arrow.'
	],
	hint: 'Do what the first two bars do: one note per beat, and the hands take turns. Then move a single note over to the other side.',
	song: 'pulse',
	mode: 'notes',
	tools: ['left', 'right'],
	hasDirections: true,
	joins: false,
	snap: 2,
	direction: down,
	start: () => beatmapOf({ notes: given() }),
	solution: () => beatmapOf({ notes: [...given(), ...answer()] }),
	example: () =>
		beatmapOf({
			notes: [
				...given(),
				note(12, right, 1, 0, down),
				note(13, left, 0, 0, down),
				note(14, right, 2, 0, up),
				note(15, left, 2, 0, up),
				note(16, right, 3, 0, down),
				note(17, left, 1, 0, down),
				note(18, left, 1, 0, up),
				note(18, right, 2, 0, up),
				note(19, left, 1, 0, down),
				note(19, right, 2, 0, down)
			]
		}),
	rules: [
		flows,
		noClashes,
		noCrossedPairs,
		crossesOver(1),
		fillsBars(section, 3),
		eachHandHits(lastHalf, 3),
		onAnySound
	]
};
