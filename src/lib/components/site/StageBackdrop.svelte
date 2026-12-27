<!--
	@component A profile's stage behind the whole page, tinted by its colour.

	The still picture shows at once. The stage in 3D loads after the page and takes its place, unless the
	visitor prefers little motion, the window is small or the computer has no graphics card.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { hasGraphicsCard } from '#lib/menu/graphicsCard.ts';
	import type { StageShowcase } from '#lib/preview/stageShowcase.ts';
	import { stagePictureOf } from '#lib/shared/stagePictures.ts';

	interface Props {
		environmentName: string;
		/** Such as `#c81414`. */
		color: string;
	}

	let { environmentName, color }: Props = $props();

	const largeWindow = '(min-width: 64rem) and (min-height: 38rem)';
	const calmMotion = '(prefers-reduced-motion: reduce)';

	let canvas: HTMLCanvasElement;
	let isMoving = $state(false);

	function mayMove(): boolean {
		if (window.matchMedia(calmMotion).matches) return false;
		return window.matchMedia(largeWindow).matches && hasGraphicsCard();
	}

	/** Once the browser has nothing more urgent to do, so the page's text comes first. */
	function whenIdle(run: () => void): () => void {
		if (!('requestIdleCallback' in window)) {
			const timer = setTimeout(run, 200);
			return () => clearTimeout(timer);
		}
		const request = requestIdleCallback(run, { timeout: 2000 });
		return () => cancelIdleCallback(request);
	}

	onMount(() => {
		if (!mayMove()) return;
		let removed = false;
		let showcase: StageShowcase | undefined;
		async function start(): Promise<void> {
			const { StageShowcase } = await import('#lib/preview/stageShowcase.ts');
			if (removed) return;
			showcase = new StageShowcase(canvas, environmentName, color, () => (isMoving = true));
		}
		const cancel = whenIdle(() => {
			start().catch((failure: unknown) => console.warn('The stage stays still', failure));
		});
		return () => {
			removed = true;
			cancel();
			showcase?.dispose();
		};
	});
</script>

<div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
	<img
		src={stagePictureOf(environmentName)}
		alt=""
		class="absolute inset-0 size-full scale-105 object-cover blur-[2px]"
	/>
	<canvas
		bind:this={canvas}
		class={[
			'absolute inset-0 size-full transition-opacity duration-1000',
			!isMoving && 'opacity-0'
		]}
		data-moving={isMoving || undefined}
	></canvas>
	<div class="veil absolute inset-0" style:--tint={color}></div>
</div>

<style>
	/* The colour over the stage, and darker where header and footer lie directly on it */
	.veil {
		background:
			linear-gradient(
				rgb(4 8 20 / 0.85),
				transparent 9rem,
				transparent calc(100% - 7rem),
				rgb(4 8 20 / 0.88)
			),
			linear-gradient(
				160deg,
				color-mix(in srgb, var(--tint) 38%, transparent),
				rgb(4 8 20 / 0.35) 55%,
				color-mix(in srgb, var(--tint) 26%, rgb(4 8 20 / 0.6))
			);
	}
</style>
