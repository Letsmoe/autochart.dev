/** The pictures of the tours, which `tools/lesson-pictures/render.mjs` makes. */
import { guidedLessons } from '#lib/learn/guidedLessons.ts';
import { lessonPictureOf } from '#lib/learn/lessonPictures.ts';
import type { TourName } from './tours';

const pictures = import.meta.glob<string>('../../assets/tours/*.webp', {
	eager: true,
	query: '?no-inline',
	import: 'default'
});

/** A tour that is also a lesson shares its picture. */
export function tourPictureOf(name: TourName): string | undefined {
	const lesson = guidedLessons.find(({ tour }) => tour === name);
	if (lesson !== undefined) {
		return lessonPictureOf(lesson.id);
	}
	return pictures[`../../assets/tours/${name}.webp`];
}
