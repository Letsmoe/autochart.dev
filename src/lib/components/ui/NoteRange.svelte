<!--
	@component A range input whose handle is a note, which strikes sparks from its track while it is dragged. What is
	put inside takes the place of the track.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { dragSparks } from './dragSparks';

	type Props = Omit<HTMLInputAttributes, 'value' | 'type' | 'children'> & {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		/** Lets the middle of the note reach the ends, for tracks that show places. */
		edgeToEdge?: boolean;
		children?: Snippet;
	};

	let {
		value = $bindable(0),
		min = 0,
		max = 100,
		step = 1,
		edgeToEdge = false,
		class: extraClass,
		style,
		children,
		...rest
	}: Props = $props();

	let note: HTMLElement;

	let share = $derived.by(() => {
		if (max <= min) return 0;
		return Math.min(1, Math.max(0, (value - min) / (max - min)));
	});
</script>

<span
	class={['note-range', edgeToEdge && 'edge-to-edge', extraClass]}
	style:--share={share}
	{style}
>
	{#if children}
		{@render children()}
	{:else}
		<span class="track"></span>
	{/if}
	<input {...rest} type="range" {min} {max} {step} bind:value {@attach dragSparks(() => note)} />
	<span bind:this={note} class="note note-blue block" aria-hidden="true">
		<svg viewBox="0 0 100 34"><path d="M6 5H94L50 29Z" /></svg>
	</span>
</span>

<style>
	.note-range {
		--block: 1.5rem;
		--inset: calc(var(--block) / 2);
		--place: calc(var(--inset) + var(--share) * (100% - 2 * var(--inset)));
		position: relative;
		display: block;
		width: 100%;
		height: 1.75rem;
	}

	.edge-to-edge {
		--inset: 0px;
	}

	.track {
		position: absolute;
		inset: calc(50% - 0.2rem) 0;
		border-radius: 999px;
		background:
			linear-gradient(90deg, var(--neon-pink), var(--neon-cyan)) 0 / var(--place) 100% no-repeat,
			rgb(255 255 255 / 0.16);
		box-shadow:
			inset 0 1px 2px rgb(0 0 0 / 0.5),
			0 0 12px -2px rgb(31 208 255 / 0.45);
	}

	/* Takes the pointer and the keys; what shows its value lies around it */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		cursor: pointer;
		appearance: none;
		opacity: 0;
	}

	/* As wide as the note, or the note would not stay under the pointer */
	input::-webkit-slider-thumb {
		width: max(1px, 2 * var(--inset));
		height: var(--block);
		appearance: none;
	}

	input::-moz-range-thumb {
		width: max(1px, 2 * var(--inset));
		height: var(--block);
		border: 0;
	}

	.block {
		--note-radius: 0.4rem;
		position: absolute;
		top: 50%;
		left: var(--place);
		display: grid;
		width: var(--block);
		height: var(--block);
		justify-items: center;
		padding-top: 0.3rem;
		pointer-events: none;
		translate: -50% -50%;
		/* Hides the track behind the see-through colours of a note */
		background-color: rgb(var(--note-dark));
		backdrop-filter: none;
		transition:
			scale 180ms var(--spring),
			filter 180ms;
	}

	svg {
		width: 68%;
		fill: white;
		stroke: white;
		stroke-width: 7;
		stroke-linejoin: round;
		filter: drop-shadow(0 0 3px rgb(255 255 255 / 0.75));
	}

	@media (hover: hover) {
		input:hover:enabled ~ .block {
			filter: brightness(1.12) drop-shadow(0 0 6px rgb(var(--note-light) / 0.8));
		}
	}

	input:active:enabled ~ .block {
		--note-edge: 0.08rem;
		scale: 1.12;
		filter: brightness(1.2) drop-shadow(0 0 9px rgb(var(--note-light)));
	}

	input:focus-visible ~ .block {
		outline: 2px solid white;
		outline-offset: 2px;
	}

	.note-range:has(:disabled) {
		opacity: 0.45;
	}

	:global(.drag-sparks) {
		position: fixed;
		inset: auto;
		margin: 0;
		border: 0;
		padding: 0;
		max-width: none;
		max-height: none;
		background: transparent;
		pointer-events: none;
	}
</style>
