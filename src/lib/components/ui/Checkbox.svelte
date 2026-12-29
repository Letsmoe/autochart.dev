<!--
	@component A checkbox that looks like a note of the game, which is cut in two when unchecked. The label
	is up to the caller.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = HTMLInputAttributes & {
		/** After a press. */
		oncheckedchange?: (isChecked: boolean) => void;
	};

	let { checked = $bindable(false), oncheckedchange, class: extraClass, ...rest }: Props = $props();

	const initiallyChecked = untrack(() => checked);

	/** Only presses animate, so that nothing moves as the page loads. */
	let wasPressed = $state(false);
	/** A new number replaces the halves that may still be falling. */
	let cutCount = $state(0);

	function change(event: Event & { currentTarget: EventTarget & HTMLInputElement }): void {
		checked = event.currentTarget.checked;
		wasPressed = true;
		if (!checked) cutCount += 1;
		oncheckedchange?.(event.currentTarget.checked);
	}
</script>

<span class={['checkbox', extraClass]}>
	<input {...rest} type="checkbox" {checked} defaultChecked={initiallyChecked} onchange={change} />
	<span class="slot" aria-hidden="true"></span>
	<span class={['cube', wasPressed && 'arriving']} aria-hidden="true"></span>
	{#key cutCount}
		{#if cutCount > 0}
			<span class="cut" aria-hidden="true">
				<span class="cube half upper"></span>
				<span class="cube half lower"></span>
				<span class="slash"></span>
			</span>
		{/if}
	{/key}
</span>

<style>
	.checkbox {
		position: relative;
		display: inline-block;
		width: 1.25rem;
		height: 1.25rem;
		flex-shrink: 0;
		vertical-align: middle;
	}

	input {
		position: absolute;
		z-index: 1;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		cursor: pointer;
		opacity: 0;
	}

	input:disabled {
		cursor: not-allowed;
	}

	.checkbox:has(input:disabled) {
		opacity: 0.5;
	}

	.slot,
	.cube,
	.cut {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.slot {
		border: 1px solid rgb(255 255 255 / 0.32);
		border-radius: 0.3rem;
		background-color: rgb(4 8 20 / 0.8);
		box-shadow: inset 0 2px 5px rgb(0 0 0 / 0.55);
	}

	input:not(:disabled):hover ~ .slot {
		border-color: var(--neon-cyan);
	}

	input:focus-visible ~ .slot {
		outline: 2px solid var(--color-hand-right);
		outline-offset: 2px;
	}

	.cube {
		border-radius: 0.3rem;
		background:
			linear-gradient(170deg, rgb(255 255 255 / 0.45), transparent 42%),
			linear-gradient(180deg, rgb(44 160 255), rgb(8 96 206));
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.7),
			inset 0 0 0 1px rgb(255 255 255 / 0.22),
			inset 0 -2px 0 rgb(4 48 122),
			0 0 10px -2px var(--neon-cyan);
	}

	/* The arrow of the note */
	.cube::after {
		content: '';
		position: absolute;
		inset: 25% 18% auto;
		height: 42%;
		background: white;
		clip-path: polygon(0 0, 100% 0, 50% 100%);
	}

	input:not(:checked) ~ .cube {
		visibility: hidden;
	}

	input:checked ~ .cube.arriving {
		animation: arrive 200ms var(--spring) backwards;
	}

	input:checked ~ .cut {
		display: none;
	}

	/* An outer glow would show as a box around the clipped half */
	.half {
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.7),
			inset 0 0 0 1px rgb(255 255 255 / 0.22),
			inset 0 -2px 0 rgb(4 48 122);
	}

	/* The light edge along the cut, of which each half keeps its side */
	.half::before {
		content: '';
		position: absolute;
		z-index: 1;
		top: calc(50% - 1.5px);
		left: -6%;
		width: 112%;
		height: 3px;
		background: white;
		rotate: -26.5deg;
	}

	.cut .upper {
		clip-path: polygon(0 0, 100% 0, 100% 25%, 0 75%);
		animation: fly-up 450ms cubic-bezier(0.3, 0.5, 0.7, 1) forwards;
	}

	.cut .lower {
		clip-path: polygon(0 75%, 100% 25%, 100% 100%, 0 100%);
		animation: fly-down 450ms cubic-bezier(0.3, 0.5, 0.7, 1) forwards;
	}

	.slash {
		position: absolute;
		top: calc(50% - 1px);
		left: -35%;
		width: 170%;
		height: 2px;
		border-radius: 2px;
		background: white;
		box-shadow:
			0 0 6px white,
			0 0 12px var(--neon-cyan);
		rotate: -26.5deg;
		animation: slash 260ms ease-out forwards;
	}

	@keyframes arrive {
		from {
			opacity: 0;
			scale: 0.25;
		}
	}

	@keyframes fly-up {
		25% {
			opacity: 1;
			translate: -2px -5px;
			rotate: -10deg;
		}
		to {
			opacity: 0;
			translate: -9px 14px;
			rotate: -55deg;
		}
	}

	@keyframes fly-down {
		25% {
			opacity: 1;
			translate: 2px 4px;
			rotate: 8deg;
		}
		to {
			opacity: 0;
			translate: 9px 22px;
			rotate: 48deg;
		}
	}

	@keyframes slash {
		from {
			opacity: 1;
			scale: 0 1;
		}
		45% {
			opacity: 1;
			scale: 1 1;
		}
		to {
			opacity: 0;
			scale: 1 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cube.arriving {
			animation: none !important;
		}

		.cut {
			display: none;
		}
	}

	@media (forced-colors: active) {
		input {
			opacity: 1;
		}

		.slot,
		.cube,
		.cut {
			display: none;
		}
	}
</style>
