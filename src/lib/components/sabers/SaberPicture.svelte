<!-- @component A small picture of a pair of sabers. It is drawn once it comes into sight and fills the width. -->
<script lang="ts">
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import { saberPictures } from '#lib/preview/saberPictures.ts';
	import type { SaberColors } from '#lib/preview/saberStudio.ts';
	import { loadSaber } from '#lib/sabers/library.ts';

	let { saber, colors }: { saber: SaberChoice; colors: SaberColors } = $props();

	let { source, id } = $derived(saber);
	let { left, right } = $derived(colors);

	function picture(choice: SaberChoice, own: SaberColors) {
		return saberPictures.inSight(() => loadSaber(choice), own);
	}
</script>

<canvas
	class="aspect-[18/11] w-full bg-night"
	width="360"
	height="220"
	aria-hidden="true"
	{@attach picture({ source, id }, { left, right })}
></canvas>
