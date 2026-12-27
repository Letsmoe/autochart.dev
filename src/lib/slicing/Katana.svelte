<!-- @component The katana that swings through whatever is cut. With it on the page, buttons can be sliced. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import leftKatana from '#lib/assets/katana-left.webp';
	import rightKatana from '#lib/assets/katana-right.webp';
	import { swingAlong, type Swing } from './cutGeometry';
	import { drawBlade, onCut, type Cut } from './cutSignal';
	import { followPointer } from './sliceable';

	interface ShownSwing extends Swing {
		id: number;
		hand: Cut['hand'];
	}

	const pictures = { left: leftKatana, right: rightKatana };

	let swings = $state.raw<ShownSwing[]>([]);
	let nextId = 0;

	function swing({ from, to, hand }: Cut): void {
		nextId += 1;
		swings = [...swings, { ...swingAlong(from, to, hand), id: nextId, hand }];
	}

	function end(id: number): void {
		swings = swings.filter((shown) => shown.id !== id);
	}

	onMount(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		// Fetched ahead, or the first swing would be over before its katana is there
		Object.values(pictures).forEach((address) => (new Image().src = address));
		const stopListening = onCut(swing);
		const putAway = drawBlade();
		return () => {
			stopListening();
			putAway();
		};
	});
</script>

<svelte:window onpointermove={followPointer} />

<div class="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
	{#each swings as { id, hand, pivot, reach, fromAngle, toAngle } (id)}
		<div
			class={['swing', hand]}
			style:left="{pivot.x}px"
			style:top="{pivot.y}px"
			style:--reach="{reach}px"
			style:--from="{fromAngle}deg"
			style:--to="{toAngle}deg"
			style:--mirror={Math.sign(toAngle - fromAngle)}
			onanimationend={() => end(id)}
		>
			<div class="trail"></div>
			<img src={pictures[hand]} alt="" class="blade" />
		</div>
	{/each}
</div>

<style>
	/* Lies at the hand and turns around it; everything in it points to the right */
	.swing {
		position: absolute;
		width: 0;
		height: 0;
		animation: swing 300ms cubic-bezier(0.3, 0.05, 0.35, 1) both;
	}

	.left {
		--light: 255 45 142;
	}

	.right {
		--light: 31 190 255;
	}

	/* The hand holds the picture at 14% of its length; the sharp side is up and leads the way */
	.blade {
		--length: calc(var(--reach) / 0.86);
		position: absolute;
		left: calc(var(--length) * -0.14);
		width: var(--length);
		max-width: none;
		transform: translateY(-50%) scaleY(calc(var(--mirror) * -1));
		filter: drop-shadow(0 0 6px rgb(var(--light) / 0.9))
			drop-shadow(0 0 22px rgb(var(--light) / 0.6));
	}

	/* The light the blade leaves behind, a wedge that ends at the blade */
	.trail {
		position: absolute;
		left: calc(var(--reach) * -1);
		top: calc(var(--reach) * -1);
		width: calc(var(--reach) * 2);
		height: calc(var(--reach) * 2);
		border-radius: 50%;
		background: conic-gradient(
			from 20deg,
			transparent,
			rgb(var(--light) / 0.15) 35deg,
			rgb(var(--light) / 0.75) 70deg,
			transparent 70deg
		);
		mask-image: radial-gradient(closest-side, transparent 38%, black 85%, black 99%, transparent);
		transform: scaleY(var(--mirror));
	}

	@keyframes swing {
		from {
			rotate: var(--from);
			opacity: 0;
		}
		15%,
		65% {
			opacity: 1;
		}
		to {
			rotate: var(--to);
			opacity: 0;
		}
	}
</style>
