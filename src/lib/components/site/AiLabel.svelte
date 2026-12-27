<!-- @component Marks a level as the generator's work. When a level gets it is up to `src/lib/level/authorship.ts`. -->
<script lang="ts">
	import SparkleIcon from 'phosphor-svelte/lib/SparkleIcon';
	import { handmadeShareNeeded } from '#lib/level/authorship.ts';
	import { wholePercent } from '#lib/shared/percent.ts';

	let { class: extraClass }: { class?: string } = $props();
</script>

<span
	class={['label', extraClass]}
	title="Charted by AutoChart, with less than {wholePercent(handmadeShareNeeded)}% edited by hand"
>
	<SparkleIcon weight="fill" aria-hidden="true" />
	AI Generated
</span>

<style>
	.label {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 0.35em;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--neon-cyan) 45%, transparent);
		background: linear-gradient(90deg, rgb(255 45 142 / 0.28), rgb(31 208 255 / 0.28));
		padding: 0.2em 0.65em;
		color: white;
		font-family: var(--font-sans);
		font-size: 0.7rem;
		font-style: normal;
		font-weight: 600;
		line-height: 1.3;
		white-space: nowrap;
	}
</style>
