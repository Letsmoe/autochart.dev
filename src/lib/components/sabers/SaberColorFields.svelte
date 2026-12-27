<!-- @component The two colours, to try a saber or shape in one's own. They only change the picture. -->
<script lang="ts">
	import { ColorField } from '#lib/components/ui/index.ts';
	import { colorPairs, saberColors } from './saberColors.svelte.ts';

	interface Props {
		/** What the two are called: the hands of a saber, or the colours of a shape. */
		labels?: { left: string; right: string };
	}

	let { labels = { left: 'Left', right: 'Right' } }: Props = $props();

	const hands = ['left', 'right'] as const;
</script>

<fieldset class="flex flex-wrap items-center gap-x-5 gap-y-2">
	<legend class="sr-only">Colours to try</legend>
	{#each hands as hand (hand)}
		<ColorField
			label={labels[hand]}
			value={saberColors[hand]}
			onchange={(color: string) => (saberColors[hand] = color)}
		/>
	{/each}
	<div class="ml-auto flex gap-1.5">
		{#each colorPairs as { name, left, right } (name)}
			<button
				type="button"
				class="glow press size-9 cursor-pointer rounded-full border border-line"
				style:background="linear-gradient(115deg, {left} 47%, {right} 53%)"
				aria-label="{name} colours"
				title={name}
				onclick={() => Object.assign(saberColors, { left, right })}
			></button>
		{/each}
	</div>
</fieldset>
