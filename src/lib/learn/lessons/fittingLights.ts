import { beatmapOf, down, every, left, light, right, run, up } from '../notation.ts';
import { calmFlashes, crashesGlow, lightsEveryBar, lightsOnSound } from '../rules/lights.ts';
import type { Lesson } from './lesson.ts';

const section = { first: 4, end: 20 };
const crashes = [4, 12];
const notes = () => run(every(1, 4, 20), [right, left], [down, down, up, up]);
const [back, ring, leftLasers, rightLasers, centre] = [0, 1, 2, 3, 4];

export const fittingLights: Lesson = {
	id: 'lights',
	title: 'Lights that fit',
	summary: 'Lights let the player see the music. Save the big ones for the big moments.',
	about:
		'The lights are not something the player cuts, but they change how the whole level feels. They work like notes: a light that changes together with a sound feels right, and one that changes on its own feels like a mistake. Keep most of them small, so the big moments really stand out.',
	clip: 'Small lights follow the drums, and when a cymbal crashes, the whole room lights up.',
	task: 'The notes are done, but the room is still dark. Give every bar at least one light that changes on a sound, and light up two or more lanes on each of the two crashes.',
	controls: [
		'Every row in the timeline is one group of lights. Click in it to place a light. To remove one, right-click it and choose “Delete”.',
		'If something is still selected, your first click only lets go of it. Just click again.'
	],
	hint: 'The crashes are at beats 4 and 12, so light at least two rows on each. After that, one light in each of the other bars is enough.',
	song: 'shine',
	mode: 'lights',
	tools: [],
	hasDirections: false,
	joins: false,
	snap: 2,
	direction: 8,
	start: () => beatmapOf({ notes: notes() }),
	solution: () =>
		beatmapOf({
			notes: notes(),
			basicEvents: [
				light(4, back, 6),
				light(4, ring, 6),
				light(8, leftLasers, 2),
				light(12, back, 6),
				light(12, centre, 2),
				light(16, rightLasers, 2)
			]
		}),
	example: () =>
		beatmapOf({
			notes: notes(),
			basicEvents: [
				...crashes.flatMap((beat) => [
					light(beat, back, 6),
					light(beat, ring, 2),
					light(beat, centre, 7)
				]),
				...every(4, 4, 20).flatMap((beat) => [
					light(beat + 1, leftLasers, 3),
					light(beat + 3, rightLasers, 7)
				])
			].sort((first, second) => first.beat - second.beat)
		}),
	rules: [lightsOnSound, lightsEveryBar(section), crashesGlow(crashes), calmFlashes]
};
