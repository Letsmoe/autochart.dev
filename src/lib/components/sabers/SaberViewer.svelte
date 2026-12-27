<!-- @component A pair of sabers in 3D, to turn around. -->
<script lang="ts">
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import { loadSaber } from '#lib/sabers/library.ts';
	import type { SaberMesh } from '#lib/sabers/model.ts';
	import ModelViewer from './ModelViewer.svelte';

	interface Props {
		/** A saber of the site, or one that is not on it yet. */
		saber: SaberChoice | SaberMesh;
		/** Its shape; the picture fills it. */
		class?: string;
	}

	let { saber, class: shapeClass }: Props = $props();

	const roomToTurn = 1.2;

	async function openStudio(canvas: HTMLCanvasElement) {
		const { SaberStudio } = await import('#lib/preview/saberStudio.ts');
		return new SaberStudio(canvas, roomToTurn);
	}

	function load() {
		if ('positions' in saber) return saber;
		return loadSaber(saber);
	}
</script>

<ModelViewer kind="saber" {openStudio} {load} class={shapeClass} />
