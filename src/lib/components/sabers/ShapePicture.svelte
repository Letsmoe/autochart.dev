<!-- @component A small picture of a shape. It is drawn once it comes into sight and fills the width. -->
<script lang="ts">
	import { shapePictures } from '#lib/preview/saberPictures.ts';
	import { loadPublishedShape } from '#lib/sabers/library.ts';
	import { colorPairs } from './saberColors.svelte.ts';

	let { id }: { id: string } = $props();

	function picture(shapeId: string) {
		return shapePictures.inSight(() => loadPublishedShape(shapeId), colorPairs[0]);
	}
</script>

<canvas
	class="aspect-[18/11] w-full bg-night"
	width="360"
	height="220"
	aria-hidden="true"
	{@attach picture(id)}
></canvas>
