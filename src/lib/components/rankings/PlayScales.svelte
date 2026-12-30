<!-- @component The numbers of a play on their scales, close together. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { playScales } from '#lib/shared/rankings/playScales.ts';
	import type { VerificationPlay } from '#lib/shared/rankings/verification.ts';
	import PlayScaleRow from './PlayScaleRow.svelte';

	interface Props {
		play: VerificationPlay;
		/** Beside the title. */
		children?: Snippet;
	}

	let { play, children }: Props = $props();

	let scales = $derived(playScales(play.measures, play.accuracy, play.otherMeasures));
</script>

<section class="shrink-0">
	<div class="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
		<h3 class="text-xl">Could a person do this?</h3>
		{#if play.otherMeasures.length > 0}
			<p class="flex items-center gap-1.5 text-xs text-muted">
				<span class="h-3 w-0.5 rounded-full bg-white/45"></span> Their other plays
			</p>
		{/if}
		{@render children?.()}
	</div>
	<ul class="grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-4">
		{#each scales as scale (scale.name)}
			<PlayScaleRow {scale} />
		{/each}
	</ul>
</section>
