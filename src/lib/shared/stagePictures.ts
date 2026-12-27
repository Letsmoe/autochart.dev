/** The pictures of the stages, which `tools/stage-pictures/render.mjs` makes. */

const pictures = import.meta.glob<string>('../assets/stages/*.webp', {
	eager: true,
	query: '?no-inline',
	import: 'default'
});

export function stagePictureOf(environmentName: string | undefined): string | undefined {
	return pictures[`../assets/stages/${environmentName}.webp`];
}
