<!-- @component A player's profile, laid out like the main menu: their public levels, the ways on and their numbers. -->
<script lang="ts">
	import ListIcon from 'phosphor-svelte/lib/ListIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import { resolve } from '$app/paths';
	import SaberTile from '#lib/components/sabers/SaberTile.svelte';
	import ShapeTile from '#lib/components/sabers/ShapeTile.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	function sum(valueOf: (level: LevelCard) => number): number {
		return data.levels.reduce((total, level) => total + valueOf(level), 0);
	}

	function notesOf(level: LevelCard): number {
		return level.difficulties.reduce((total, difficulty) => total + difficulty.notes, 0);
	}

	let isOwn = $derived(data.user?.id === data.id);
	let numbers = $derived([
		['Levels', data.levels.length],
		['Downloads', sum((level) => level.downloadCount)],
		['Thumbs up', sum((level) => level.upCount)],
		['Notes placed', sum(notesOf)]
	] as const);
</script>

<svelte:head>
	<title>{data.name} · AutoChart</title>
</svelte:head>

<div
	class="my-8 shrink-0 text-center fit:mt-[clamp(1rem,100vh-42rem,9vh)] fit:mb-[clamp(1rem,100vh-42rem,7vh)]"
>
	<h1 class="neon-text text-5xl break-words sm:text-7xl">{data.name}</h1>
</div>

<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:42%] lg:grid-cols-[1.15fr_1.35fr_0.85fr] fit:pb-6"
>
	<section class="lean-left panel flex flex-col max-lg:order-2" aria-labelledby="levels-heading">
		<h2 id="levels-heading" class="mb-2 text-2xl">Levels</h2>
		<div class="scroll-box">
			{#each data.levels as level (level.id)}
				<LevelRow {level} />
			{:else}
				<p class="text-muted">No public levels yet.</p>
			{/each}
			{#if data.sabers.length > 0}
				<h2 class="mt-4 mb-2 text-2xl">Sabers</h2>
				<ul class="grid grid-cols-2 gap-2">
					{#each data.sabers as saber (saber.id)}
						<li>
							<SaberTile
								saber={{ source: 'published', id: saber.id }}
								title={saber.title}
								note="{saber.downloadCount} downloads"
							/>
						</li>
					{/each}
				</ul>
			{/if}
			{#if data.shapes.length > 0}
				<h2 class="mt-4 mb-2 text-2xl">Shapes</h2>
				<ul class="grid grid-cols-2 gap-2">
					{#each data.shapes as { id, title, downloadCount } (id)}
						<li><ShapeTile {id} {title} note="{downloadCount} downloads" /></li>
					{/each}
				</ul>
			{/if}
		</div>
	</section>

	<nav aria-label="Menu" class="grid grid-cols-2 gap-3">
		{#if isOwn}
			<MenuTile icon={ListIcon} href={resolve('my-levels')} label="My levels" color="blue" />
		{:else}
			<MenuTile icon={MusicNotesIcon} href={resolve('browse')} label="Browse" color="blue" />
		{/if}
		<MenuTile
			icon={PlusIcon}
			href={resolve('editor')}
			label="Create"
			color="red"
			data-sveltekit-reload
		/>
		{#if isOwn}
			<MenuTile
				icon={SlidersHorizontalIcon}
				href={resolve('settings')}
				label="Settings"
				color="blue"
				small
			/>
			<MenuTile
				icon={UploadSimpleIcon}
				href={resolve('publish')}
				label="Upload a zip"
				color="red"
				small
			/>
		{/if}
	</nav>

	<section class="lean-right panel scroll-box max-lg:order-3" aria-labelledby="numbers-heading">
		<h2 id="numbers-heading" class="mb-3 text-2xl">In numbers</h2>
		<dl class="menu-text grid grid-cols-2 gap-4 lg:grid-cols-1">
			{#each numbers as [label, value] (label)}
				<div>
					<dt class="text-lg text-muted">{label}</dt>
					<dd class="text-4xl tabular-nums">{value.toLocaleString('en')}</dd>
				</div>
			{/each}
		</dl>
	</section>
</div>
