<!--
	@component The edge of a pane, which resizes its parent when dragged or moved with the arrow keys. A double click
	brings back the usual size.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	interface Props {
		label: string;
		/** The side of the pane it lies on. */
		edge: 'left' | 'top';
		/** Told the wanted size in pixels, or nothing for the usual one. */
		onresize: (size: number | undefined) => void;
		class?: ClassValue;
	}

	let { label, edge, onresize, class: extraClass }: Props = $props();

	const keyStep = 24;
	const orientations = { left: 'vertical', top: 'horizontal' } as const;
	const growingKeys = { left: 'ArrowLeft', top: 'ArrowUp' };
	const shrinkingKeys = { left: 'ArrowRight', top: 'ArrowDown' };

	let handle: HTMLElement;
	/** For screen readers, which only ask while the handle has the focus. */
	let announcedSize = $state(0);
	/** While dragging: the pointer's place and the pane's size add up to this. */
	let sum: number | undefined;

	function sizeOfPane(): number {
		const { width, height } = (handle.parentElement as HTMLElement).getBoundingClientRect();
		return { left: width, top: height }[edge];
	}

	function placeOf(event: PointerEvent): number {
		return { left: event.clientX, top: event.clientY }[edge];
	}

	function press(event: PointerEvent): void {
		if (event.button !== 0) {
			return;
		}
		handle.setPointerCapture(event.pointerId);
		sum = placeOf(event) + sizeOfPane();
	}

	function drag(event: PointerEvent): void {
		if (sum !== undefined) {
			onresize(Math.round(sum - placeOf(event)));
		}
	}

	async function resizeWithKey(event: KeyboardEvent): Promise<void> {
		const direction =
			Number(event.key === growingKeys[edge]) - Number(event.key === shrinkingKeys[edge]);
		if (direction === 0) {
			return;
		}
		event.preventDefault();
		// The same keys move through the song elsewhere
		event.stopPropagation();
		onresize(Math.round(sizeOfPane() + direction * keyStep));
		await tick();
		announceSize();
	}

	function announceSize(): void {
		announcedSize = Math.round(sizeOfPane());
	}
</script>

<button
	bind:this={handle}
	type="button"
	role="slider"
	aria-label={label}
	aria-orientation={orientations[edge]}
	aria-valuenow={announcedSize}
	aria-valuetext={`${announcedSize} pixels`}
	title="Drag to resize, double-click for the usual size"
	class={['handle', edge, extraClass]}
	onpointerdown={press}
	onpointermove={drag}
	onlostpointercapture={() => (sum = undefined)}
	onfocus={announceSize}
	ondblclick={() => onresize(undefined)}
	onkeydown={resizeWithKey}
></button>

<style>
	.handle {
		position: absolute;
		z-index: 10;
		touch-action: none;
		outline: none;
	}

	.left {
		inset: 0 auto 0 -0.3rem;
		width: 0.6rem;
		cursor: col-resize;
	}

	.top {
		inset: -0.3rem 0 auto;
		height: 0.6rem;
		cursor: row-resize;
	}

	/* The line that lights up in the middle of what can be grabbed */
	.handle::after {
		content: '';
		position: absolute;
		inset: 0.24rem;
		border-radius: 999px;
		background-color: var(--neon-cyan);
		opacity: 0;
		transition: opacity 150ms;
	}

	.left::after {
		inset-block: 0;
	}

	.top::after {
		inset-inline: 0;
	}

	.handle:is(:hover, :active, :focus-visible)::after {
		opacity: 1;
	}
</style>
