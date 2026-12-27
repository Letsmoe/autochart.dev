<!-- @component A shape for light shows in 3D, to turn around. -->
<script lang="ts">
	import { loadPublishedShape } from '#lib/sabers/library.ts';
	import type { SaberMesh } from '#lib/sabers/model.ts';
	import ModelViewer from './ModelViewer.svelte';

	interface Props {
		/** The id of one on the site, or one that is not on it yet. */
		shape: string | SaberMesh;
		/** The proportions of the picture. */
		class?: string;
	}

	let { shape, class: pictureClass }: Props = $props();

	async function openStudio(canvas: HTMLCanvasElement) {
		const { ShapeStudio } = await import('#lib/preview/shapeStudio.ts');
		return new ShapeStudio(canvas);
	}

	function load() {
		if (typeof shape === 'string') return loadPublishedShape(shape);
		return shape;
	}
</script>

<ModelViewer kind="shape" {openStudio} {load} class={pictureClass} />
