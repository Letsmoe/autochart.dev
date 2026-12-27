<!--
	@component A player's profile: who they are, their public levels, what they like best, the ways on and their
	numbers. Their stage is behind the page and their colour tints it.
-->
<script lang="ts">
	import FlagIcon from 'phosphor-svelte/lib/FlagIcon';
	import ListIcon from 'phosphor-svelte/lib/ListIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import { resolve } from '$app/paths';
	import PlayerStanding from '#lib/components/rankings/PlayerStanding.svelte';
	import SaberTile from '#lib/components/sabers/SaberTile.svelte';
	import ShapeTile from '#lib/components/sabers/ShapeTile.svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import ProfileShowcase from '#lib/components/site/ProfileShowcase.svelte';
	import StageBackdrop from '#lib/components/site/StageBackdrop.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import { panelOpacity, profileShades } from '#lib/shared/profileColors.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	function sum(valueOf: (level: LevelCard) => number): number {
		return data.levels.reduce((total, level) => total + valueOf(level), 0);
	}

	function notesOf(level: LevelCard): number {
		return level.difficulties.reduce((total, difficulty) => total + difficulty.notes, 0);
	}

	let isOwn = $derived(data.user?.id === data.id);
	let profile = $derived(data.profile);
	let shades = $derived(profileShades(profile.badge.color));
	let isTinted = $derived(Boolean(profile.badge.color || profile.stage));
	let hasShowcase = $derived(Boolean(profile.favourite || profile.saber));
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

{#if profile.stage}
	<!-- A new scene for another profile, stage or colour -->
	{#key `${data.id} ${profile.stage} ${shades.accent}`}
		<StageBackdrop environmentName={profile.stage} color={shades.accent} />
	{/key}
{/if}

<div
	class={['profile', isTinted && 'tinted']}
	style:--base={shades.base}
	style:--accent={shades.accent}
	style:--panel={shades.panel}
	style:--opacity="{panelOpacity * 100}%"
>
	<header class="panel mb-4 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3 px-5! py-3!">
		<Avatar name={data.name} badge={profile.badge} class="size-24 text-5xl" />
		<div class="min-w-0 flex-1 basis-56">
			<h1 class="name pr-2 text-5xl break-words sm:text-6xl">{data.name}</h1>
			{#if profile.bio}
				<p
					class="mt-1 max-h-[4.5rem] max-w-prose overflow-y-auto break-words whitespace-pre-line"
					data-testid="bio"
				>
					{profile.bio}
				</p>
			{/if}
		</div>
		{#if isOwn}
			<Button href="/settings/profile">Edit profile</Button>
		{:else}
			<Button href="/users/{data.id}/report" variant="ghost" size="small">
				<FlagIcon weight="bold" class="size-4" aria-hidden="true" />
				Report
			</Button>
		{/if}
	</header>

	<!-- The padding holds the outer edges of the leaning panels, which reach further out the taller they are -->
	<div
		class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:25%] [--lean:9deg] lg:grid-cols-[1.15fr_1.35fr_0.85fr] fit:pt-[1.5dvh] fit:pb-[5dvh]"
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

		<div class="scroll-box flex min-w-0 flex-col gap-3">
			{#if hasShowcase}
				<ProfileShowcase
					level={profile.favourite}
					saber={profile.saber}
					colors={{ left: shades.base, right: shades.accent }}
				/>
			{/if}
			<nav aria-label="Menu" class="grid grid-cols-2 gap-3">
				{#if isOwn}
					<MenuTile
						icon={ListIcon}
						href={resolve('my-levels')}
						label="My levels"
						color="blue"
						small={hasShowcase}
					/>
				{:else}
					<MenuTile
						icon={MusicNotesIcon}
						href={resolve('browse')}
						label="Browse"
						color="blue"
						small={hasShowcase}
					/>
				{/if}
				<MenuTile
					icon={PlusIcon}
					href={resolve('editor')}
					label="Create"
					color="red"
					small={hasShowcase}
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
		</div>

		<section class="lean-right panel scroll-box max-lg:order-3" aria-labelledby="numbers-heading">
			<h2 id="numbers-heading" class="mb-3 text-2xl">In numbers</h2>
			<PlayerStanding playerId={data.id} playerName={data.name} {isOwn} {...data.social} />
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
</div>

<style>
	.profile {
		display: contents;
	}

	.name {
		color: var(--accent);
		filter: drop-shadow(0 0 16px color-mix(in srgb, var(--base) 55%, transparent));
	}

	.tinted :global(.panel) {
		background-color: color-mix(in srgb, var(--panel) var(--opacity), transparent);
		box-shadow:
			inset 0 2px 0 color-mix(in srgb, var(--base) 75%, transparent),
			inset 0 0 0 1px rgb(255 255 255 / 0.1),
			0 18px 50px -30px var(--base);
	}

	.tinted :global(.panel h2) {
		color: var(--accent);
	}
</style>
