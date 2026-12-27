<!-- @component A bar of actions that floats above what they are for and points at it. Its parent has to be positioned. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { scale } from 'svelte/transition';

	interface Props {
		label: string;
		/** What it points at, in pixels from the left and the top of the parent. */
		x: number;
		y?: number;
		/** The parent's, which the bar stays inside. */
		width: number;
		/** For the tour, see `steps.ts`. */
		tourTarget?: string;
		children: Snippet;
	}

	let { label, x, y = 0, width, tourTarget, children }: Props = $props();

	const edge = 8;
	const gap = 12;
	const arrowInset = 24;

	let barWidth = $state(0);
	let left = $derived(Math.max(edge, Math.min(width - barWidth - edge, x - barWidth / 2)));
	let arrowLeft = $derived(
		Math.max(arrowInset, Math.min(barWidth - arrowInset, Math.round(x - left)))
	);
</script>

<div
	class="floating-bar"
	role="group"
	aria-label={label}
	data-tour={tourTarget}
	style:left="{left}px"
	style:bottom="calc(100% - {y - gap}px)"
	style:--arrow-left="{arrowLeft}px"
	bind:offsetWidth={barWidth}
	transition:scale={{ duration: 160, start: 0.9 }}
>
	{@render children()}
</div>

<style>
	.floating-bar {
		--bar-color: rgb(9 16 34 / 0.82);
		position: absolute;
		z-index: 20;
		display: flex;
		width: max-content;
		max-width: calc(100% - 1rem);
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
		transform-origin: var(--arrow-left) bottom;
		padding: 0.35rem;
		font-size: 0.875rem;
	}

	/* On a layer of its own, as nothing inside a blurred element could blur what is behind that */
	.floating-bar::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border: 1px solid rgb(255 255 255 / 0.14);
		border-radius: 0.8rem;
		background-color: var(--bar-color);
		backdrop-filter: blur(16px) saturate(1.3);
		box-shadow: 0 10px 34px rgb(0 0 0 / 0.5);
	}

	.floating-bar::after {
		content: '';
		position: absolute;
		top: 100%;
		left: calc(var(--arrow-left) - 0.45rem);
		border: 0.45rem solid transparent;
		border-top-color: var(--bar-color);
	}
</style>
