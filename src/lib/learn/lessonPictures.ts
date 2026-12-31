/** The pictures of the lessons, which `tools/lesson-pictures/render.mjs` makes. */

const pictures = import.meta.glob<string>('../assets/lessons/*.webp', {
	eager: true,
	query: '?no-inline',
	import: 'default'
});

export function lessonPictureOf(lessonId: string): string | undefined {
	return pictures[`../assets/lessons/${lessonId}.webp`];
}
