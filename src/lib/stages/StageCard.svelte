<!-- @component A saved stage as a tile: its picture, its name and a line about it. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { StageSummary } from '#lib/shared/stages.ts';

	interface Props {
		stage: StageSummary;
		note: string;
		/** Buttons over the picture. */
		buttons?: Snippet;
	}

	let { stage, note, buttons }: Props = $props();
</script>

<div class="relative">
	<figure class="flex flex-col overflow-hidden rounded-lg border-2 border-line bg-night">
		<img
			src={stage.pictureAddress}
			alt=""
			width="640"
			height="360"
			loading="lazy"
			decoding="async"
			class="aspect-video h-auto w-full"
		/>
		<figcaption class="min-w-0 px-2 py-1">
			<span class="block truncate text-sm font-semibold">{stage.name}</span>
			<span class="block truncate text-xs text-muted">{note}</span>
		</figcaption>
	</figure>
	{#if buttons}
		<div class="absolute top-1 right-1 flex gap-1">{@render buttons()}</div>
	{/if}
</div>
