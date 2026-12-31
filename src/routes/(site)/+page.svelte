<!--
	@component The start page: recommended levels, the main menu, the weekly challenge, featured players, the top of
	the rankings and something from the workshop.
-->
<script lang="ts">
	import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import PaintBrushIcon from 'phosphor-svelte/lib/PaintBrushIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import UserIcon from 'phosphor-svelte/lib/UserIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import { resolve } from '$app/paths';
	import ChallengeBanner from '#lib/components/challenges/ChallengeBanner.svelte';
	import TopPlayers from '#lib/components/rankings/TopPlayers.svelte';
	import FeaturedPlayers from '#lib/components/site/FeaturedPlayers.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import WorkshopTile from '#lib/components/workshop/WorkshopTile.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>AutoChart · Community levels for Beat Saber</title>
	<meta
		name="description"
		content="Play Beat Saber levels made by players, climb the leaderboards, share sabers and stages, or make a level from your own song."
	/>
</svelte:head>

<h1 class="sr-only">AutoChart: community levels for Beat Saber</h1>

<div
	class="room fills mt-[17vh] grid grid-cols-1 items-start gap-5 [--eye-height:42%] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] fit:mt-[clamp(2rem,100vh-42rem,24vh)]"
>
	<section class="lean-left panel scroll-box max-lg:order-3" aria-labelledby="recommended-heading">
		<h2 id="recommended-heading" class="mb-2 text-2xl">Recommended</h2>
		{#each data.recommended as level (level.id)}
			<LevelRow {level} />
		{:else}
			<p class="text-muted">None yet. Yours could be the first.</p>
		{/each}
	</section>

	<div class="scroll-box flex flex-col gap-3">
		<nav aria-label="Menu" class="grid grid-cols-2 gap-3">
			<MenuTile icon={MusicNotesIcon} href={resolve('browse')} label="Browse" color="blue" />
			<MenuTile
				icon={PlusIcon}
				href={resolve('editor')}
				label="Create"
				color="red"
				data-sveltekit-reload
			/>
			<MenuTile icon={TrophyIcon} href={resolve('rankings')} label="Rankings" color="blue" small />
			<MenuTile
				icon={PaintBrushIcon}
				href={resolve('workshop')}
				label="Workshop"
				color="red"
				small
			/>
			{#if data.user}
				<MenuTile
					icon={VirtualRealityIcon}
					href={resolve('headset')}
					label="Headset"
					color="blue"
					small
				/>
			{:else}
				<MenuTile icon={UserIcon} href={resolve('sign-up')} label="Join" color="blue" small />
			{/if}
			<MenuTile
				icon={DownloadSimpleIcon}
				href={resolve('mod')}
				label="Get the mod"
				color="red"
				small
			/>
		</nav>
		{#if data.challenge}
			<ChallengeBanner view={data.challenge} />
		{/if}
		{#if data.featured.length > 0}
			<FeaturedPlayers players={data.featured} />
		{/if}
	</div>

	<div class="lean-right scroll-box flex min-w-0 flex-col gap-4 max-lg:order-2">
		<TopPlayers places={data.top.places} badges={data.top.badges} />
		<section class="panel p-4!" aria-labelledby="workshop-heading">
			<div class="mb-2 flex items-center justify-between gap-2">
				<h2 id="workshop-heading" class="text-2xl">New in the workshop</h2>
				<a href={resolve('workshop')} class="text-link text-sm">All</a>
			</div>
			<ul class="grid grid-cols-2 gap-2">
				{#each data.workshop.items as item (`${item.kind} ${item.id}`)}
					<li>
						<WorkshopTile
							{item}
							maker={item.ownerId ? data.workshop.makers[item.ownerId] : undefined}
							namesKind
						/>
					</li>
				{/each}
			</ul>
		</section>
	</div>
</div>
