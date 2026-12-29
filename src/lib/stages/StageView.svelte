<!--
	@component A saved stage in 3D. Drag to look around; its motions run, unless the visitor wants less motion.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { PreviewScene } from '#lib/preview/scene.ts';
	import { readStage } from './stageContent';
	import { stagePreviewContent } from './stagePreview';

	interface Props {
		/** The saved stage as JSON. */
		content: string;
		label: string;
	}

	let { content, label }: Props = $props();

	let canvas = $state.raw<HTMLCanvasElement>();
	let hasFailed = $state(false);

	function open(target: HTMLCanvasElement): () => void {
		const stage = readStage(content);
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const scene = new PreviewScene(target, calm);
		scene.editing = true;
		scene.playing = true;
		scene.setCameraMode('free');
		scene.setContent(stagePreviewContent(stage));
		const size = new ResizeObserver(() => {
			scene.resize(target.clientWidth, target.clientHeight);
		});
		size.observe(target);
		const start = performance.now();
		let frame = 0;
		function draw(now: number): void {
			frame = requestAnimationFrame(draw);
			let seconds = 0;
			if (!calm) {
				seconds = Math.max(0, now - start) / 1000;
			}
			scene.render(seconds);
		}
		frame = requestAnimationFrame(draw);
		return () => {
			cancelAnimationFrame(frame);
			size.disconnect();
			scene.dispose();
		};
	}

	onMount(() => {
		if (canvas === undefined) return;
		try {
			return open(canvas);
		} catch (failure) {
			console.error('The stage cannot be shown', failure);
			hasFailed = true;
		}
	});
</script>

<div
	role="group"
	aria-label={label}
	class="relative aspect-video overflow-hidden rounded-xl bg-night"
>
	<canvas
		bind:this={canvas}
		class="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
	></canvas>
	{#if hasFailed}
		<p class="absolute inset-0 grid place-items-center text-muted" role="status">
			The stage could not be shown.
		</p>
	{/if}
</div>
