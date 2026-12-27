<!-- @component The levels an account has uploaded, with who can see them and how they are doing. -->
<script lang="ts">
	import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
	import ThumbsDownIcon from 'phosphor-svelte/lib/ThumbsDownIcon';
	import ThumbsUpIcon from 'phosphor-svelte/lib/ThumbsUpIcon';
	import { resolve } from '$app/paths';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import type { LevelCard } from '#lib/shared/catalogue.ts';

	let { levels }: { levels: LevelCard[] } = $props();

	const visibilityNames = { draft: 'Draft', unlisted: 'Unlisted', public: 'Public' } as const;

	function countsOf(level: LevelCard) {
		return [
			{ label: 'downloads', value: level.downloadCount, Icon: DownloadSimpleIcon },
			{ label: 'thumbs up', value: level.upCount, Icon: ThumbsUpIcon },
			{ label: 'thumbs down', value: level.downCount, Icon: ThumbsDownIcon }
		];
	}
</script>

<!-- Full loads, since the other pages must not get the editor's isolation headers -->
<section class="panel" aria-labelledby="published-heading" data-sveltekit-reload>
	<h2 id="published-heading" class="mb-3 text-2xl">On the site</h2>
	<ul class="flex flex-col gap-2">
		{#each levels as level (level.id)}
			<li>
				<LevelRow {level} />
				{@render state(level)}
			</li>
		{/each}
	</ul>
</section>

{#snippet state(level: LevelCard)}
	<div class="flex flex-wrap items-center gap-x-4 gap-y-1 pb-2 pl-17 text-sm">
		{#if level.moderation !== 'visible'}
			<span class="rounded-full bg-hand-left-strong px-2 text-xs font-semibold">
				{level.moderation} by a moderator
			</span>
		{/if}
		{#if level.takenDown}
			<span class="rounded-full bg-hand-left-strong px-2 text-xs font-semibold">
				taken down by a copyright notice
			</span>
			<a
				href="{resolve('/editor')}?level={level.id}"
				class="text-link"
				title="Opens without the song"
			>
				Edit the charts
			</a>
		{/if}
		<span class="w-20 rounded-full border border-line text-center text-xs font-semibold">
			{visibilityNames[level.visibility]}
		</span>
		{#each countsOf(level) as { label, value, Icon } (label)}
			<span class="flex min-w-10 items-center gap-1.5 tabular-nums" title={label}>
				<Icon weight="bold" class="size-4 text-muted" aria-hidden="true" />
				{value}<span class="sr-only">{label}</span>
			</span>
		{/each}
	</div>
{/snippet}
