<!-- @component Tells before publishing whether a level gets the label “AI Generated”, and what it takes to lose it. -->
<script lang="ts">
	import { handmadeShare, handmadeShareNeeded, type Level } from '#lib/level/index.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import AiLabel from './AiLabel.svelte';

	let { level }: { level: Level } = $props();

	let handmade = $derived(handmadeShare(level));
	let isLabelled = $derived(handmade < handmadeShareNeeded);
	let needed = wholePercent(handmadeShareNeeded);
</script>

{#if handmade < 1}
	<section class="panel flex flex-col gap-3" aria-label="How it was made">
		{#if isLabelled}
			<p class="flex flex-wrap items-center gap-x-2 gap-y-1">
				This level will carry the label <AiLabel />
			</p>
		{:else}
			<p>This level counts as made by you, so it gets no “AI Generated” label.</p>
		{/if}
		<div
			class="meter"
			role="meter"
			aria-label="Edited by hand"
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={wholePercent(handmade)}
			style:--share={Math.min(1, handmade / handmadeShareNeeded)}
		></div>
		<p class="text-sm text-muted">
			<strong class="text-ink">{wholePercent(handmade)}% edited by hand.</strong>
			{#if isLabelled}
				Place, change or remove {needed}% of the notes, bombs and walls and the label goes away.
				Lights do not count.
			{/if}
		</p>
	</section>
{/if}

<style>
	.meter {
		position: relative;
		overflow: hidden;
		height: 0.5rem;
		border-radius: 999px;
		background-color: rgb(255 255 255 / 0.12);
	}

	.meter::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: linear-gradient(90deg, var(--neon-pink), var(--neon-cyan));
		clip-path: inset(0 calc(100% - var(--share) * 100%) 0 0 round 999px);
	}
</style>
