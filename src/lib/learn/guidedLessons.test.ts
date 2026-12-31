import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createTours } from '#lib/editor/tutorial/tours.ts';
import { showOf } from '#lib/elements/showFiles.ts';
import { guidedLessonOf, guidedLessons, guidedLevel } from './guidedLessons.ts';
import { lessons } from './lessons/index.ts';

describe.each(guidedLessons)('$id', (lesson) => {
	it('has a picture and a tour of its own', () => {
		expect(existsSync(`src/lib/assets/lessons/${lesson.id}.webp`)).toBe(true);
		expect(createTours(true)[lesson.tour].steps.length).toBeGreaterThan(0);
		expect(guidedLessons.filter(({ tour }) => tour === lesson.tour)).toHaveLength(1);
	});

	it('opens a level with notes, lights and its elements', () => {
		const [difficulty] = guidedLevel(lesson, new Uint8Array()).difficulties;
		expect(difficulty.beatmap.notes.length).toBeGreaterThan(0);
		expect(difficulty.beatmap.basicEvents.length).toBeGreaterThan(0);
		expect(showOf(difficulty).elements).toEqual(lesson.elements);
	});
});

describe('guided lessons', () => {
	it('are found by their id, which no other lesson has', () => {
		expect(guidedLessonOf('cues')?.tour).toBe('cues');
		expect(guidedLessonOf(null)).toBeUndefined();
		const ids = [...lessons, ...guidedLessons].map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});
