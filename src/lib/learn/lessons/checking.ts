/** What the tests of the lessons share. */
import type { Beatmap } from '#lib/level/index.ts';
import { checkLesson } from '../check.ts';
import type { Lesson } from './lesson.ts';

export function messages(lesson: Lesson, beatmap: Beatmap): string[] {
	return checkLesson(lesson, beatmap).map((finding) => finding.message);
}
