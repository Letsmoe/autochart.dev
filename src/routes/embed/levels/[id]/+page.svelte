<!--
	@component A level's preview for frames on other websites. It may be framed, so it holds nothing that acts for
	a visitor, and every link leaves the frame.
-->
<script lang="ts">
	import ArrowSquareOutIcon from 'phosphor-svelte/lib/ArrowSquareOutIcon';
	import { resolve } from '$app/paths';
	import AiLabel from '#lib/components/site/AiLabel.svelte';
	import CoverArt from '#lib/components/site/CoverArt.svelte';
	import { difficultyChoiceLabel, songLineOf } from '#lib/components/site/formatting.ts';
	import LevelPreviewSlot from '#lib/components/site/LevelPreviewSlot.svelte';
	import { Select } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let level = $derived(data.level);
	let options = $derived(
		level.difficulties.map((difficulty) => ({
			value: `${difficulty.characteristic}/${difficulty.name}`,
			label: difficultyChoiceLabel(difficulty)
		}))
	);
	// The hardest one first
	let chosen = $derived(options.at(-1)?.value);
	let songLine = $derived(songLineOf(level));
</script>

<svelte:head>
	<title>{level.title} · AutoChart</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main
	class="flex h-dvh flex-col overflow-hidden bg-night"
	data-sveltekit-reload
	data-sveltekit-preload-data="off"
>
	<header class="flex shrink-0 items-center gap-2 px-2 py-1.5">
		<CoverArt {level} class="size-10 shrink-0 rounded-md sm:size-14" />
		<div class="min-w-0 flex-1">
			<h1 class="truncate pr-1 text-xl leading-tight sm:text-3xl">{level.title}</h1>
			<!-- One below the other where the frame is narrow, so that neither is cut off -->
			<p class="flex flex-col text-xs leading-tight text-muted sm:flex-row sm:gap-1.5 sm:text-sm">
				{#if songLine}
					<span class="truncate">{songLine}</span>
					<span class="hidden sm:inline" aria-hidden="true">·</span>
				{/if}
				<span class="truncate sm:shrink-0">Mapped by {level.ownerName}</span>
			</p>
		</div>
		<a
			href={resolve(`levels/${level.id}`)}
			target="_blank"
			rel="noopener"
			aria-label="Open on AutoChart"
			title="Open on AutoChart"
			class="glow press grid size-9 shrink-0 place-items-center rounded-full bg-white/8 hover:bg-white/20"
		>
			<ArrowSquareOutIcon weight="bold" class="size-5" aria-hidden="true" />
		</a>
	</header>
	<div class="frame-player relative min-h-0 flex-1">
		{#key level.id}
			<LevelPreviewSlot {level} difficulty={chosen} class="size-full rounded-none!" />
		{/key}
		<div class="pointer-events-none absolute inset-x-2 top-1.5 flex items-start gap-2">
			{#if options.length > 1}
				<Select
					label="Difficulty"
					hiddenLabel
					compact
					{options}
					bind:value={chosen}
					class="pointer-events-auto [&_select]:h-6! [&_select]:text-xs!"
				/>
			{/if}
			{#if level.aiGenerated}<AiLabel class="pointer-events-auto ml-auto" />{/if}
		</div>
	</div>
</main>

<style>
	/* The player makes its controls smaller by this box, see `LevelPreview.svelte` */
	.frame-player {
		container: framePlayer / size;
	}
</style>
