import { any, beatmapOf, down, every, left, right, run, up } from '../notation.ts';
import { flows, noClashes, noCrossedPairs } from '../rules/swings.ts';
import { followsOneVoice } from '../rules/rhythm.ts';
import { melodyBeats, songs } from '../songs.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 20 };
const turns = [down, down, up, up];

export const oneVoice: Lesson = {
	id: 'follow-the-music',
	title: 'Pick who you follow',
	summary: 'Drums or melody? Follow one of them at a time, so the player hears what they cut.',
	about:
		'A song has many sounds at once, but the player only has two sabers. So a mapper picks one sound and follows it for a while, for example the drums or the melody. If you jump back and forth between them, the player can no longer hear what they are cutting, and the notes feel random.',
	clip: 'These notes follow the melody. Try to hum along, and you will notice that each cut fits.',
	task: 'This level is empty, and it is all yours. Map four bars, and choose for each bar if you follow the drums or the melody. You can change your mind when a new bar begins.',
	controls: [
		'The two rows of dots show you where the drums and the melody play.',
		'Click a cell to place a note. Notes with a dot can be cut in any direction, and they are fine here.'
	],
	hint: 'The drums are easier, they are the steady pulse on every beat. The melody also plays between the beats. You need at least half of the sounds you follow.',
	song: 'duet',
	mode: 'notes',
	tools: ['left', 'right'],
	hasDirections: true,
	joins: false,
	snap: 2,
	direction: any,
	start: () => beatmapOf({}),
	solution: () => beatmapOf({ notes: run(every(1, 4, 20), [right, left], turns) }),
	example: () => beatmapOf({ notes: run(melodyBeats(songs.duet), [right, left], turns) }),
	rules: [followsOneVoice(section), flows, noClashes, noCrossedPairs]
};
