/** Lessons in the full editor: a practice level, and a tour that leads through it. */
import type { TourName } from '#lib/editor/tutorial/tours.ts';
import { plainArrangement } from '#lib/elements/kinds.ts';
import { emptyShow, type ElementShow, type LightElement } from '#lib/elements/model.ts';
import { withShow } from '#lib/elements/showFiles.ts';
import type { BasicEvent, Level } from '#lib/level/index.ts';
import { lessonLevel } from './level.ts';
import { beatmapOf, down, every, left, light, right, run, up } from './notation.ts';

export interface GuidedLesson {
	id: string;
	title: string;
	/** What it is about, in one sentence for the list of lessons. */
	summary: string;
	tour: TourName;
	/** What the practice level has besides notes. */
	lights: BasicEvent[];
	elements: LightElement[];
}

/** After it the level is empty, so there is room to try things. */
const lastBeat = 36;
const beats = every(1, 4, lastBeat);
const [back, ring, leftLasers, rightLasers, centre] = [0, 1, 2, 3, 4];

const someLights = every(4, 4, lastBeat).flatMap((beat) => [
	light(beat, back, 6),
	light(beat, centre, 2),
	light(beat + 1, leftLasers, 3),
	light(beat + 2, ring, 2),
	light(beat + 3, rightLasers, 7)
]);

const singleLine: LightElement = {
	id: 'line',
	kind: 'line',
	position: [-5, 2.5, -12],
	rotation: [0, 0, 20],
	scale: [0.12, 4, 0.12],
	color: 'left'
};

const rowOfLines: LightElement = {
	id: 'row',
	kind: 'line',
	position: [0, 4.5, -18],
	scale: [0.12, 2, 0.12],
	color: 'right',
	arrangement: { ...plainArrangement, type: 'row', count: 9, spacing: [2, 0, 0] }
};

export const guidedLessons: GuidedLesson[] = [
	{
		id: 'the-editor',
		title: 'Find your way around',
		summary: 'This is the full editor. Take a walk through it, it is easier than it looks.',
		tour: 'workspace',
		lights: someLights,
		elements: []
	},
	{
		id: 'patterns',
		title: 'Patterns',
		summary: 'Found something that feels good? Keep it, and use it again in every level.',
		tour: 'patterns',
		lights: someLights,
		elements: []
	},
	{
		id: 'light-effects',
		title: 'A whole lightshow',
		summary: 'You know single lights already. Now change many at once and use ready effects.',
		tour: 'lights',
		lights: someLights,
		elements: []
	},
	{
		id: 'light-elements',
		title: 'Shapes made of light',
		summary: 'Place your own lines, rings and stars around the lane, wherever you want.',
		tour: 'elements',
		lights: someLights,
		elements: []
	},
	{
		id: 'copies-and-motion',
		title: 'One becomes many',
		summary: 'Turn a single line into a tunnel or a ring, and let it spin to the beat.',
		tour: 'copies',
		lights: someLights,
		elements: [singleLine]
	},
	{
		id: 'cues',
		title: 'Shapes that dance',
		summary: 'A cue changes a shape at one moment of the song. Send a wave through a row.',
		tour: 'cues',
		lights: someLights,
		elements: [rowOfLines]
	},
	{
		id: 'your-stage',
		title: 'Your own stage',
		summary: 'Pick the room and its colours, or hide it and build your own from light.',
		tour: 'stage',
		lights: someLights,
		elements: [{ ...singleLine, mirror: 'swapped' }]
	}
];

export function guidedLessonOf(id: string | null): GuidedLesson | undefined {
	return guidedLessons.find((lesson) => lesson.id === id);
}

export function guidedLevel(lesson: GuidedLesson, audio: Uint8Array): Level {
	const notes = run(beats, [right, left], [down, down, up, up]);
	const basicEvents = [...lesson.lights].sort((first, second) => first.beat - second.beat);
	const level = lessonLevel('yourTurn', audio, beatmapOf({ notes, basicEvents }));
	level.info.songName = `Practice: ${lesson.title}`;
	if (lesson.elements.length === 0) {
		return level;
	}
	const show: ElementShow = { ...emptyShow, elements: lesson.elements };
	return withShow(level, level.difficulties, show);
}
