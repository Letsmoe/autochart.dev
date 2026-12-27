<!-- @component The level chosen in the song list: its difficulties, and what to do with it. -->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import AiLabel from './AiLabel.svelte';
	import CoverArt from './CoverArt.svelte';
	import DifficultyPicker from './DifficultyPicker.svelte';
	import { formatDuration } from './formatting';
	import LevelPreviewSlot from './LevelPreviewSlot.svelte';

	let { level }: { level: LevelCard } = $props();

	let difficultyIndex = $state(0);
	let difficulty = $derived(level.difficulties[difficultyIndex]);
	let facts = $derived([
		['Notes/s', difficulty.notesPerSecond.toFixed(1)],
		['Notes', difficulty.notes],
		['Walls', difficulty.walls],
		['Bombs', difficulty.bombs],
		['Arcs', difficulty.arcs],
		['Chains', difficulty.chains]
	]);
</script>

<section aria-label="Chosen level" class="panel scroll-box flex flex-col gap-3">
	<div class="flex items-center gap-4">
		<CoverArt {level} class="size-20 shrink-0 rounded-md" />
		<div class="menu-text min-w-0">
			<h2 class="line-clamp-2 pr-2 text-4xl break-words">{level.title}</h2>
			<p class="truncate text-xl text-muted">{level.songAuthorName}</p>
			<p class="text-lg text-muted">
				{formatDuration(level.durationSeconds)} · by {level.ownerName} · {level.downloadCount} downloads
			</p>
			{#if level.aiGenerated}<AiLabel class="mt-1" />{/if}
		</div>
	</div>
	<LevelPreviewSlot
		class="aspect-[2.15]"
		{level}
		difficulty="{difficulty.characteristic}/{difficulty.name}"
	/>
	<DifficultyPicker difficulties={level.difficulties} bind:index={difficultyIndex} />
	<dl class="grid grid-cols-6 gap-2">
		{#each facts as [name, value] (name)}
			<div class="menu-text">
				<dt class="text-base text-muted">{name}</dt>
				<dd class="text-2xl tabular-nums">{value}</dd>
			</div>
		{/each}
	</dl>
	<div class="flex flex-wrap gap-2">
		<Button
			class="flex-1"
			href="/api/levels/{level.id}/archive?download"
			data-sveltekit-reload
			download
		>
			Download
		</Button>
		<Button variant="secondary" href="/levels/{level.id}">Open</Button>
		<Button variant="secondary" href="/editor?level={level.id}" data-sveltekit-reload>Edit</Button>
	</div>
</section>
