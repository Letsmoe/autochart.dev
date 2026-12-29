<!-- @component An unfinished level that everybody may watch, as a card that leads to it. -->
<script lang="ts">
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import { resolve } from '$app/paths';
	import type { OpenLevelEntry } from '#lib/shared/openLevels.ts';
	import CoverArt from './CoverArt.svelte';
	import { difficultyLabel, formatAge } from './formatting';

	interface Props {
		level: OpenLevelEntry;
	}

	let { level }: Props = $props();

	let difficulties = $derived(level.difficulties.map(({ name }) => difficultyLabel(name)));
</script>

<a
	href={resolve(`watch/${level.id}`)}
	class="glow flex items-center gap-4 rounded-md border border-dashed border-white/25 bg-raised/60 p-3 no-underline hover:border-hand-right"
>
	<CoverArt {level} class="size-20 shrink-0 rounded-md" />
	<span class="min-w-0 flex-1">
		<span class="menu-text block truncate pt-1 pr-1.5 text-2xl">
			{level.songName || 'Untitled'}
		</span>
		<span class="block truncate text-muted">{level.ownerName}</span>
		<span class="block truncate text-sm text-muted">{difficulties.join(', ')}</span>
	</span>
	<span class="menu-text shrink-0 self-start pt-1 text-right text-lg">
		{#if level.isLive}
			<span class="block text-success">Live</span>
			<span class="flex items-center justify-end gap-1.5 text-base text-muted tabular-nums">
				<EyeIcon class="size-4" aria-hidden="true" />
				{level.viewerCount}<span class="sr-only">watching</span>
			</span>
		{:else}
			<span class="block text-base text-muted">{formatAge(level.editedAt)}</span>
		{/if}
	</span>
</a>
