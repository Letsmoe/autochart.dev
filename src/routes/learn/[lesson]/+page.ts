import { error } from '@sveltejs/kit';
import { lessons } from '#lib/learn/lessons/index.ts';
import type { PageLoad } from './$types';

// Everything here needs the browser: audio, WebGL and what is kept in it.
export const ssr = false;

export const load: PageLoad = ({ params }) => {
	if (!lessons.some((lesson) => lesson.id === params.lesson)) {
		error(404, 'There is no such lesson.');
	}
	return { lessonId: params.lesson };
};
