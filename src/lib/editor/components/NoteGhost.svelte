<!-- @component A note or bomb that is not there yet, drawn flat in its cell. -->
<script lang="ts">
	import { isDot, turnOf } from '#lib/level/index.ts';
	import type { LevelColors } from '#lib/preview/colors.ts';
	import type { Ghost } from '../ghost';

	interface Props {
		ghost: Ghost;
		colors: LevelColors;
		/** Stands out more than one that only follows the pointer. */
		isClear: boolean;
	}

	let { ghost, colors, isClear }: Props = $props();
</script>

{#if ghost === 'bomb'}
	<span class="size-1/2 rounded-full bg-[#3a3f55]/80 ring-2 ring-white/50"></span>
{:else}
	<svg
		viewBox="-50 -50 100 100"
		class={['size-4/5', isClear ? 'opacity-95' : 'opacity-55']}
		style:rotate="{-turnOf(ghost.direction) - ghost.angleOffset}deg"
		aria-hidden="true"
	>
		<rect
			x="-44"
			y="-44"
			width="88"
			height="88"
			rx="16"
			fill={ghost.color === 0 ? colors.saberLeft : colors.saberRight}
		/>
		{#if isDot(ghost.direction)}
			<circle r="15" fill="white" />
		{:else}
			<path
				d="M-28 -30H28L0 -6Z"
				fill="white"
				stroke="white"
				stroke-width="6"
				stroke-linejoin="round"
			/>
		{/if}
	</svg>
{/if}
