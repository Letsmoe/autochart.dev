<!--
	@component An uploaded or own model in 3D, in the colours from `saberColors`. It turns by itself until somebody
	drags it, and stands still for visitors who want less motion.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { ModelStudio } from '#lib/preview/studioRoom.ts';
	import type { SaberMesh } from '#lib/sabers/model.ts';
	import type { ModelKind } from '#lib/shared/sabers.ts';
	import { saberColors } from './saberColors.svelte.ts';

	interface Props {
		kind: ModelKind;
		openStudio: (canvas: HTMLCanvasElement) => Promise<ModelStudio>;
		/** Called again when anything it reads at once has changed. */
		load: () => SaberMesh | Promise<SaberMesh>;
		/** Its shape; the picture fills it. */
		class?: string;
	}

	let { kind, openStudio, load, class: shapeClass = 'aspect-video' }: Props = $props();

	const turnsPerSecond = 0.09;
	const radiansPerPixel = 0.012;

	let canvas = $state.raw<HTMLCanvasElement>();
	let studio = $state.raw<ModelStudio>();
	let mesh = $state.raw<SaberMesh>();
	let hasFailed = $state(false);
	let message = $derived.by(() => {
		if (hasFailed) return `The ${kind} could not be shown.`;
		return `Loading the ${kind}…`;
	});
	/** Of the whole model, in radians. */
	let turn = 0;
	let tilt = 0;
	let turning = true;

	function fail(failure: unknown): void {
		console.error('The model cannot be shown', failure);
		hasFailed = true;
	}

	function draw(): void {
		if (mesh !== undefined) studio?.render(turn, tilt);
	}

	async function open(target: HTMLCanvasElement): Promise<void> {
		const opened = await openStudio(target);
		if (target.isConnected) {
			studio = opened;
			return;
		}
		opened.dispose();
	}

	/** Draws while the canvas is in sight, as often as the screen shows a new picture. */
	function keepTurning(target: HTMLCanvasElement): () => void {
		let frame = 0;
		let last = 0;
		function step(now: number): void {
			const seconds = Math.min(0.1, (now - last) / 1000);
			last = now;
			frame = requestAnimationFrame(step);
			if (!turning) return;
			turn += seconds * turnsPerSecond * 2 * Math.PI;
			draw();
		}
		const sight = new IntersectionObserver(([entry]) => {
			cancelAnimationFrame(frame);
			if (entry.isIntersecting) frame = requestAnimationFrame(step);
		});
		sight.observe(target);
		return () => {
			sight.disconnect();
			cancelAnimationFrame(frame);
		};
	}

	function followSize(target: HTMLCanvasElement, view: ModelStudio): () => void {
		const size = new ResizeObserver(() => {
			view.resize(target.clientWidth, target.clientHeight);
			draw();
		});
		size.observe(target);
		return () => size.disconnect();
	}

	onMount(() => {
		const target = canvas;
		if (target === undefined) return;
		turning = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		open(target).catch(fail);
		const stopTurning = keepTurning(target);
		return () => {
			stopTurning();
			studio?.dispose();
		};
	});

	$effect(() => {
		if (canvas !== undefined && studio !== undefined) return followSize(canvas, studio);
	});

	$effect(() => {
		const loading = load();
		hasFailed = false;
		if ('positions' in loading) {
			mesh = loading;
			return;
		}
		let gone = false;
		mesh = undefined;
		loading.then(
			(loaded) => {
				if (!gone) mesh = loaded;
			},
			(failure) => {
				if (!gone) fail(failure);
			}
		);
		return () => (gone = true);
	});

	$effect(() => {
		if (mesh === undefined || studio === undefined) return;
		studio.show(mesh, { left: '#ffffff', right: '#ffffff' }, draw);
	});

	// After the one above, which makes what is coloured
	$effect(() => {
		const { left, right } = saberColors;
		if (mesh === undefined || studio === undefined) return;
		studio.setColors({ left, right });
		draw();
	});

	function drag(event: PointerEvent): void {
		if (event.buttons === 0) return;
		turning = false;
		turn += event.movementX * radiansPerPixel;
		const steeper = tilt + event.movementY * radiansPerPixel;
		tilt = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, steeper));
		draw();
	}

	function turnTo(degrees: number): void {
		turning = false;
		turn = (degrees / 180) * Math.PI;
		draw();
	}
</script>

<div
	role="group"
	aria-label="The {kind} in 3D"
	class={[
		'relative overflow-hidden rounded-xl bg-night outline-hand-right has-focus-visible:outline-2',
		shapeClass
	]}
>
	<canvas
		bind:this={canvas}
		class="absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing"
		onpointerdown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
		onpointermove={drag}
	></canvas>
	<!-- For the keyboard, instead of dragging -->
	<input
		type="range"
		class="sr-only"
		aria-label="Turn the {kind}"
		min="0"
		max="360"
		step="10"
		value="0"
		oninput={(event) => turnTo(event.currentTarget.valueAsNumber)}
	/>
	{#if mesh === undefined || studio === undefined}
		<p class="absolute inset-0 grid place-items-center text-muted" role="status">{message}</p>
	{/if}
</div>
