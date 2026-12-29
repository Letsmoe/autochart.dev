<!--
	@component A player's profile: who they are, their numbers, their public levels, and what they earned and like
	best. Their stage is behind the page and their colour tints it.
-->
<script lang="ts">
	import FlagIcon from 'phosphor-svelte/lib/FlagIcon';
	import { resolve } from '$app/paths';
	import BadgeShelf from '#lib/components/badges/BadgeShelf.svelte';
	import PlayerStanding from '#lib/components/rankings/PlayerStanding.svelte';
	import SaberTile from '#lib/components/sabers/SaberTile.svelte';
	import ShapeTile from '#lib/components/sabers/ShapeTile.svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import FollowButton from '#lib/components/site/FollowButton.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import PlaylistTile from '#lib/components/site/PlaylistTile.svelte';
	import ProfileShowcase from '#lib/components/site/ProfileShowcase.svelte';
	import StageBackdrop from '#lib/components/site/StageBackdrop.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import { followerLabel, type FollowState } from '#lib/shared/following.ts';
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
	let follow = $derived(data.follow);

	function showFollow(state: FollowState) {
		follow = state;
	}
	let profile = $derived(data.profile);
	let shades = $derived(profileShades(profile.badge.color));
	let isTinted = $derived(Boolean(profile.badge.color || profile.stage));
	let hasShowcase = $derived(Boolean(profile.favourite || profile.saber));
	let hasShelf = $derived(data.user?.id === data.id || data.badges.earned.length > 0);
	let hasAside = $derived(hasShowcase || hasShelf);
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
			<p class="menu-text text-lg text-muted">{followerLabel(follow.followerCount)}</p>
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
			<Button href="/following" variant="secondary">Following</Button>
			<Button href="/settings" variant="secondary">Settings</Button>
			<Button href="/settings/profile">Edit profile</Button>
		{:else}
			<FollowButton
				mapperId={data.id}
				mapperName={data.name}
				isFollowed={follow.isFollowed}
				signedIn={data.user !== undefined}
				onchange={showFollow}
			/>
			<Button href="/users/{data.id}/report" variant="ghost" size="small">
				<FlagIcon weight="bold" class="size-4" aria-hidden="true" />
				Report
			</Button>
		{/if}
	</header>

	<!-- The padding holds the outer edges of the leaning panels, which reach further out the taller they are -->
	<div
		class={[
			'room fills grid grid-cols-1 items-start gap-5 [--eye-height:25%] [--lean:9deg] fit:pt-[1.5dvh] fit:pb-[5dvh]',
			hasAside
				? 'lg:grid-cols-[minmax(0,0.8fr)_minmax(0,2fr)_minmax(0,1fr)]'
				: 'lg:grid-cols-[minmax(0,0.8fr)_minmax(0,3fr)]'
		]}
	>
		<section class="lean-left panel scroll-box max-lg:order-3" aria-labelledby="numbers-heading">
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

		<section class="panel flex min-w-0 flex-col max-lg:order-1" aria-labelledby="levels-heading">
			<h2 id="levels-heading" class="mb-2 text-2xl">Levels</h2>
			<div class="scroll-box">
				<div class="flex flex-col gap-2">
					{#each data.levels as level (level.id)}
						<LevelRow {level} large />
					{:else}
						<p class="text-muted">No public levels yet.</p>
					{/each}
				</div>
				{#if data.playlists.length > 0}
					<h2 class="mt-4 mb-2 text-2xl">Playlists</h2>
					<ul class="grid grid-cols-2 gap-2">
						{#each data.playlists as playlist (playlist.id)}
							<li><PlaylistTile {playlist} /></li>
						{/each}
					</ul>
				{/if}
				{#if isOwn}
					<p class="mt-3">
						<a href={resolve('playlists?show=mine')} class="text-link">Your playlists</a>
					</p>
				{/if}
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

		{#if hasAside}
			<div class="lean-right scroll-box flex min-w-0 flex-col gap-3 max-lg:order-2">
				{#if hasShelf}
					<BadgeShelf shelf={data.badges} {isOwn} />
				{/if}
				{#if hasShowcase}
					<ProfileShowcase
						level={profile.favourite}
						saber={profile.saber}
						colors={{ left: shades.base, right: shades.accent }}
					/>
				{/if}
			</div>
		{/if}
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
