<!-- @component A note of the main menu: a link with `href`, a button without. -->
<script lang="ts">
	import type { IconComponentProps } from 'phosphor-svelte';
	import type { Component } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { sliceable } from '#lib/slicing/sliceable.ts';

	type Props = HTMLAnchorAttributes &
		HTMLButtonAttributes & {
			label: string;
			/** A second, smaller line; not on small tiles. */
			hint?: string;
			color: 'red' | 'blue';
			small?: boolean;
			/** How much waits behind it; not shown for 0. */
			badge?: number;
			icon: Component<IconComponentProps>;
		};

	type TilePointerEvent = PointerEvent & { currentTarget: HTMLElement };

	let {
		href,
		label,
		hint,
		color,
		small = false,
		badge = 0,
		class: extraClass,
		icon: Icon,
		...rest
	}: Props = $props();

	const mostTiltDegrees = 9;
	const hands = { red: 'left', blue: 'right' } as const;

	let tilt = $state({ x: 0, y: 0 });
	let kind = $derived.by(() => {
		if (href) return { tag: 'a', attributes: { href } };
		return { tag: 'button', attributes: { type: 'button' } };
	});

	/** Leans the side under the pointer away, as if it were pressed there. */
	function lean(event: TilePointerEvent): void {
		if (event.pointerType !== 'mouse') return;
		const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
		const across = (event.clientX - left) / width - 0.5;
		const down = (event.clientY - top) / height - 0.5;
		tilt = { x: -down * mostTiltDegrees, y: across * mostTiltDegrees };
	}

	function straighten(): void {
		tilt = { x: 0, y: 0 };
	}
</script>

<svelte:element
	this={kind.tag}
	{...kind.attributes}
	class={['tile glow press-inside', small ? 'h-20' : 'large h-40 sm:h-52', extraClass]}
	style:--tilt-x="{tilt.x}deg"
	style:--tilt-y="{tilt.y}deg"
	onpointermove={lean}
	onpointerleave={straighten}
	{...rest}
	{@attach sliceable(hands[color])}
>
	<span data-face class={['face note', `note-${color}`]}>
		{#if !small}
			<svg viewBox="0 0 100 34" class="arrow" aria-hidden="true">
				<path d="M6 5H94L50 29Z" />
			</svg>
		{/if}
		<span class="flex flex-col items-center">
			<span class="flex items-center gap-3">
				<Icon weight="bold" class={small ? 'size-6' : 'size-8'} aria-hidden="true" />
				<span
					class={['menu-text pt-1 whitespace-nowrap', small ? 'text-2xl' : 'text-3xl sm:text-4xl']}
				>
					{label}
				</span>
				{#if badge > 0}
					<span
						class="menu-text min-w-7 rounded-full bg-white px-2 pt-1 text-center text-xl text-night tabular-nums"
					>
						{badge}<span class="sr-only"> waiting</span>
					</span>
				{/if}
			</span>
			{#if hint && !small}
				<span class="px-4 text-center text-sm text-white/85">{hint}</span>
			{/if}
		</span>
	</span>
</svelte:element>

<style>
	.tile {
		--cut-gap: 7px;
		display: grid;
		cursor: pointer;
		border-radius: 1.1rem;
		color: white;
		text-decoration: none;
		user-select: none;
		transform: perspective(44rem) rotateX(var(--tilt-x)) rotateY(var(--tilt-y));
		transition: transform 160ms ease-out;
	}

	.tile:disabled {
		cursor: default;
		opacity: 0.45;
	}

	.face {
		--note-radius: 1.1rem;
		--note-edge: 0.5rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding-bottom: 0.4rem;
	}

	.large .face {
		--note-radius: 1.6rem;
		--note-edge: 0.75rem;
		justify-content: space-between;
		padding: 1.4rem 0.4rem 2rem;
	}

	.large {
		border-radius: 1.6rem;
	}

	/* Pushed in, the block shows less of its lower edge */
	.tile:active .face {
		--note-edge: 0.2rem;
	}

	/* The white arrow of a note, which glows */
	.arrow {
		width: min(72%, 12rem);
		fill: white;
		stroke: white;
		stroke-width: 7;
		stroke-linejoin: round;
		filter: drop-shadow(0 0 7px rgb(255 255 255 / 0.75));
	}

	/* Firefox stops blurring behind all panels of a leaning column if something in it has a perspective too */
	:global(:is(.lean-left, .lean-right)) .tile {
		transform: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.tile {
			transform: none;
		}
	}
</style>
