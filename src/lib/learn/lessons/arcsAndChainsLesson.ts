import { arc, beatmapOf, chain, down, left, note, right, up } from '../notation.ts';
import { arcsFollowHeldNotes, arcsKeepTheHand, chainsOnHits } from '../rules/arcsAndChains.ts';
import { flows, noClashes } from '../rules/swings.ts';
import { fillsBars } from '../rules/rhythm.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 20 };
const notes = () => [
	note(4, right, 2, 0, down),
	note(6, right, 2, 0, up),
	note(8, left, 1, 0, down),
	note(10, left, 1, 0, up),
	note(12, right, 2, 0, down),
	note(14, right, 2, 0, up),
	note(16, left, 1, 2, down),
	note(18, right, 2, 2, down)
];

export const arcsAndChainsLesson: Lesson = {
	id: 'arcs-and-chains',
	title: 'Arcs and chains',
	summary: 'An arc is for a long sound, a chain is for a quick burst. Neither is hard to use.',
	about:
		'An arc is the glowing line between two notes. Mappers use it when a sound is held for a long time, and it shows the player how to move from one note to the next. A chain is a note cut into small pieces. It fits a quick burst like a drum roll, because one swing goes through all of them. Only its first piece has an arrow, the others just need to be touched.',
	clip: 'The saber glides along while the melody is held. At the drum roll, one swing takes the whole chain.',
	task: 'The notes are already in place. Join two of them with an arc where the melody holds a long sound, then turn a note on a drum hit into a chain.',
	controls: [
		'For an arc, click a note in the timeline, then Ctrl-click the next one of the same colour.',
		'For a chain, select a single note.'
	],
	hint: 'The melody holds a long sound from beat 4 to beat 6, so those two notes make a good arc. The drum roll starts at beat 16, which is a good place for the chain.',
	song: 'glide',
	mode: 'notes',
	tools: ['left', 'right'],
	hasDirections: true,
	joins: true,
	snap: 2,
	direction: down,
	start: () => beatmapOf({ notes: notes() }),
	solution: () => {
		const [first, second, , , , , roll] = notes();
		return beatmapOf({ notes: notes(), arcs: [arc(first, second)], chains: [chain(roll)] });
	},
	example: () => {
		const all = notes();
		return beatmapOf({
			notes: all,
			arcs: [arc(all[0], all[1]), arc(all[2], all[3]), arc(all[4], all[5])],
			chains: [chain(all[6]), chain(all[7])]
		});
	},
	rules: [
		arcsFollowHeldNotes,
		arcsKeepTheHand,
		chainsOnHits,
		flows,
		noClashes,
		fillsBars(section, 1)
	]
};
