<!-- @component The start page: recommended levels, the main menu, the weekly challenge, featured players and how the site works. -->
<script lang="ts">
	import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import UserIcon from 'phosphor-svelte/lib/UserIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import { resolve } from '$app/paths';
	import ChallengeBanner from '#lib/components/challenges/ChallengeBanner.svelte';
	import FeaturedPlayers from '#lib/components/site/FeaturedPlayers.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import StepList from '#lib/components/site/StepList.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { modAddress } from '#lib/shared/modAddress.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const steps = [
		{
			title: 'Drop a song',
			text: 'Your browser charts it. It stays private.'
		},
		{ title: 'Make it yours', text: 'Change notes and lights in 3D.' },
		{
			title: 'Play it',
			text: 'On your headset, or publish it.'
		}
	];
</script>

<svelte:head>
	<title>AutoChart · Community levels for Beat Saber</title>
	<meta
		name="description"
		content="Browse, preview and download Beat Saber levels made by players, or make one from your own song."
	/>
</svelte:head>

<h1 class="sr-only">AutoChart: community levels for Beat Saber</h1>

<div
	class="room fills mt-[17vh] grid grid-cols-1 items-start gap-5 [--eye-height:42%] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] fit:mt-[clamp(2rem,100vh-42rem,24vh)]"
>
	<section class="lean-left panel scroll-box max-lg:order-2" aria-labelledby="recommended-heading">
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
				href={modAddress}
				label="Get the mod"
				color="red"
				small
				rel="external"
			/>
		</nav>
		{#if data.challenge}
			<ChallengeBanner view={data.challenge} />
		{/if}
		{#if data.featured.length > 0}
			<FeaturedPlayers players={data.featured} />
		{/if}
	</div>

	<section class="lean-right panel scroll-box max-lg:order-3" aria-labelledby="steps-heading">
		<h2 id="steps-heading" class="mb-3 text-2xl">How it works</h2>
		<StepList {steps} />
	</section>
</div>
