<!-- @component A button on a floating bar that opens a small panel with settings above or below the bar. -->
<script lang="ts">
	import type { IconComponentProps } from 'phosphor-svelte';
	import { untrack, type Component, type Snippet } from 'svelte';
	import BarButton from './BarButton.svelte';

	interface Props {
		label: string;
		icon: Component<IconComponentProps>;
		caption?: string;
		/** What the panel must not cover, in pixels from the left of the window. */
		beside?: () => Span | undefined;
		children: Snippet;
	}

	interface Span {
		left: number;
		right: number;
	}

	let { label, icon, caption, beside, children }: Props = $props();

	const panelId = $props.id();
	const edge = 8;
	const gap = 12;

	let anchor: HTMLElement;
	let open = $state(false);

	function closeOutside(event: PointerEvent): void {
		if (!anchor.contains(event.target as Node)) {
			open = false;
		}
	}

	/** Escape closes only the panel and leaves the selection alone. */
	function closeWithKey(event: KeyboardEvent): void {
		if (event.key !== 'Escape' || !open) {
			return;
		}
		event.stopPropagation();
		open = false;
		anchor.querySelector('button')?.focus();
	}

	/** The shortest way to a place that is inside the window and beside what has to stay in sight. */
	function wayAside({ left, right }: DOMRect, seen: Span | undefined): number {
		const beyondRight = Math.max(0, right + edge - window.innerWidth);
		const beyondLeft = Math.max(0, edge - left);
		const inside = beyondLeft - beyondRight;
		if (seen === undefined || left + inside > seen.right || right + inside < seen.left) {
			return inside;
		}
		const ways = [seen.left - gap - right, seen.right + gap - left].filter(
			(way) => left + way >= edge && right + way <= window.innerWidth - edge
		);
		return ways.toSorted((first, second) => Math.abs(first) - Math.abs(second))[0] || inside;
	}

	/** Once when it opens, as a panel that moves is hard to use. */
	function findPlace(panel: HTMLElement): void {
		const seen = untrack(() => beside?.());
		panel.style.translate = `${wayAside(panel.getBoundingClientRect(), seen)}px`;

		const button = anchor.getBoundingClientRect();
		const roomAbove = button.top - gap - edge;
		const roomBelow = window.innerHeight - button.bottom - gap - edge;
		panel.classList.toggle('below', roomBelow > roomAbove);
		panel.style.maxHeight = `${Math.max(roomAbove, roomBelow)}px`;
	}
</script>

<svelte:window onpointerdown={closeOutside} />

<div
	bind:this={anchor}
	class="relative"
	role="presentation"
	data-open-popover={open || undefined}
	onkeydown={closeWithKey}
>
	<BarButton
		{label}
		{icon}
		{caption}
		aria-expanded={open}
		aria-controls={panelId}
		onclick={() => (open = !open)}
	/>
	{#if open}
		<div
			id={panelId}
			class="popover"
			role="group"
			aria-label={label}
			onwheel={(event) => event.stopPropagation()}
			{@attach findPlace}
		>
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.popover {
		position: absolute;
		z-index: 1;
		bottom: calc(100% + 0.75rem);
		left: calc(50% - 10.5rem);
		display: flex;
		width: 21rem;
		flex-direction: column;
		gap: 0.75rem;
		overflow-y: auto;
		border: 1px solid rgb(255 255 255 / 0.14);
		border-radius: 0.8rem;
		background-color: rgb(9 16 34 / 0.82);
		padding: 0.9rem;
		backdrop-filter: blur(16px) saturate(1.3);
		box-shadow: 0 10px 34px rgb(0 0 0 / 0.5);
	}

	.popover:global(.below) {
		top: calc(100% + 0.75rem);
		bottom: auto;
	}
</style>
