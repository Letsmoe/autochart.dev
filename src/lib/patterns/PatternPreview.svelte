<!-- @component A pattern played in a loop on the grid, beside all of it from above with time to the right. -->
<script lang="ts">
	import type { PatternContent } from '#lib/shared/patterns.ts';
	import { previewOf } from './previewShapes';

	let { content, class: extraClass }: { content: PatternContent; class?: string } = $props();

	let preview = $derived(previewOf(content));

	/** Of the arrow of a down cut, by cut direction. */
	const arrowTurns = [180, 0, 90, -90, 135, -135, 45, -45];
	const handColors = ['var(--color-hand-left)', 'var(--color-hand-right)'];
</script>

{#snippet face(color: number, direction: number, size: number)}
	<rect
		x={-size / 2}
		y={-size / 2}
		width={size}
		height={size}
		rx={size / 5}
		fill={handColors[color]}
	/>
	{#if direction === 8}
		<circle r={size / 7} fill="white" />
	{:else}
		<path
			d="M-0.32 -0.34H0.32L0 -0.04Z"
			fill="white"
			transform="rotate({arrowTurns[direction]}) scale({size})"
		/>
	{/if}
{/snippet}

{#snippet bomb(size: number)}
	<circle r={size / 2.4} fill="#10131f" stroke="#8b91ab" stroke-width={size / 8} />
{/snippet}

<svg
	viewBox="0 0 240 68"
	class={['preview w-full', extraClass]}
	style:--loop="{preview.seconds}s"
	aria-hidden="true"
>
	{#each [0, 1, 2, 3] as column (column)}
		{#each [0, 1, 2] as row (row)}
			<rect
				x={2 + column * 18}
				y={8 + row * 18}
				width="16"
				height="16"
				rx="3"
				fill="white"
				fill-opacity="0.07"
			/>
		{/each}
	{/each}
	{#each preview.walls as wall, index (index)}
		<rect
			class={['flash', wall.delay === 0 && 'first']}
			style:animation-delay="{wall.delay}s"
			x={wall.front.x}
			y={wall.front.y}
			width={wall.front.width}
			height={wall.front.height}
			rx="3"
			fill="var(--color-hand-left)"
			fill-opacity="0.35"
		/>
		<rect
			x={wall.above.x}
			y={wall.above.y}
			width={wall.above.width}
			height={wall.above.height}
			rx="2"
			fill="var(--color-hand-left)"
			fill-opacity="0.22"
			stroke="var(--color-hand-left)"
			stroke-opacity="0.6"
		/>
	{/each}
	{#each preview.arcs as arc, index (index)}
		<path d={arc.path} fill="none" stroke={handColors[arc.color]} stroke-width="2" opacity="0.55" />
	{/each}
	{#each preview.links as link, index (index)}
		<circle cx={link.x} cy={link.y} r="1.6" fill={handColors[link.color]} />
	{/each}
	{#each preview.objects as object, index (index)}
		<g transform="translate({object.front.x} {object.front.y})">
			<g class={['flash', object.delay === 0 && 'first']} style:animation-delay="{object.delay}s">
				{#if object.color === undefined}
					{@render bomb(14)}
				{:else}
					{@render face(object.color, object.direction, 14)}
				{/if}
			</g>
		</g>
		<g transform="translate({object.above.x} {object.above.y})">
			{#if object.color === undefined}
				{@render bomb(9)}
			{:else}
				{@render face(object.color, object.direction, 9)}
			{/if}
		</g>
	{/each}
	<rect class="playhead" x="80" y="6" width="1.5" height="56" fill="white" opacity="0.6" />
</svg>

<style>
	.flash {
		opacity: 0;
		transform-box: fill-box;
		transform-origin: center;
		animation: flash var(--loop) ease-out infinite backwards;
	}

	.playhead {
		animation: sweep var(--loop) linear infinite;
	}

	@keyframes flash {
		0% {
			opacity: 1;
			transform: scale(1.18);
		}
		12% {
			opacity: 1;
			transform: scale(1);
		}
		30%,
		100% {
			opacity: 0;
			transform: scale(0.9);
		}
	}

	@keyframes sweep {
		to {
			translate: 152px 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.flash {
			animation: none;
		}

		.flash.first {
			opacity: 1;
		}

		.playhead {
			display: none;
		}
	}
</style>
