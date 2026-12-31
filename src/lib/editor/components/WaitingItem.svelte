<!-- @component Says on the start screen what from the workshop goes into the level that is opened next. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import PatternPreview from '#lib/patterns/PatternPreview.svelte';
	import type { ItemToUse } from '#lib/shared/workshop.ts';

	let { item }: { item: ItemToUse } = $props();

	let name = $derived.by(() => {
		if (item.kind === 'stage') return item.stage.name;
		return item.pattern.name;
	});
</script>

<section
	class="panel mb-4 flex shrink-0 flex-wrap items-center gap-4 p-3!"
	aria-label="From the workshop"
>
	<div class="w-36 shrink-0 overflow-hidden rounded-lg bg-night">
		{#if item.kind === 'stage'}
			<img src={item.stage.pictureAddress} alt="" width="640" height="360" class="h-auto w-full" />
		{:else}
			<PatternPreview content={item.pattern.content} />
		{/if}
	</div>
	<div class="min-w-48 flex-1">
		<h2 class="truncate pr-1 text-2xl">{name}</h2>
		<p class="text-muted">Open the level it is for, or drop a song to start a new one.</p>
	</div>
	<Button variant="ghost" size="small" href={resolve('/editor')} data-sveltekit-reload>
		Not now
	</Button>
</section>
