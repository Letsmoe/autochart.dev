<!-- @component The players with the most groove: everyone, friends, or one country. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatGroove, formatPercent } from '#lib/components/rankings/numbers.ts';
	import PlaceChange from '#lib/components/rankings/PlaceChange.svelte';
	import PlayerTable from '#lib/components/rankings/PlayerTable.svelte';
	import Podium from '#lib/components/rankings/Podium.svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const scopes = [
		{ scope: 'everyone', label: 'Everyone' },
		{ scope: 'friends', label: 'Friends' },
		{ scope: 'country', label: 'My country' }
	] as const;

	const emptyTexts = {
		everyone: 'Nobody yet. Be the first.',
		friends: 'None of your friends yet.',
		country: 'Nobody from your country yet.'
	};

	const podiumSize = 3;

	let own = $derived(data.board.own);
	let onPodium = $derived.by(() => {
		if (data.page > 0 || data.search !== '') return [];
		return data.board.places.slice(0, podiumSize);
	});
	let listed = $derived(data.board.places.slice(onPodium.length));
	let mostGroove = $derived(Math.max(1, ...data.board.places.map(({ groove }) => groove)));
	let emptyText = $derived.by(() => {
		if (data.search !== '') return 'No player matches.';
		return emptyTexts[data.scope];
	});

	function addressOf(scope: string, page = 0): string {
		const search = encodeURIComponent(data.search);
		return resolve(`rankings?scope=${scope}&page=${page}&search=${search}`);
	}
</script>

<PageTitle title="Rankings" />
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:25%] [--lean:8deg] lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] fit:pt-[1.5dvh] fit:pb-[3dvh]"
>
	<div class="scroll-box min-w-0">
		<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
			{#if data.user}
				<nav aria-label="Players shown" class="panel flex w-fit flex-wrap gap-1 px-2! py-1.5!">
					{#each scopes as { scope, label } (scope)}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in `addressOf` -->
						<a
							href={addressOf(scope)}
							aria-current={scope === data.scope ? 'page' : undefined}
							class="menu-text glow press rounded-md px-3 pt-2 pb-1.5 text-xl text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink"
						>
							{label}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{/each}
				</nav>
			{/if}
			<form action={resolve('rankings')} role="search" data-sveltekit-keepfocus>
				<input type="hidden" name="scope" value={data.scope} />
				<input
					type="search"
					name="search"
					class="control w-52"
					placeholder="Search players"
					aria-label="Search players"
					maxlength="50"
					value={data.search}
				/>
			</form>
		</div>
		{#if data.board.places.length === 0}
			<p class="panel menu-text text-2xl">{emptyText}</p>
		{/if}
		{#if onPodium.length > 0}
			<Podium places={onPodium} badges={data.badges} />
		{/if}
		{#if listed.length > 0}
			<PlayerTable players={listed} badges={data.badges} ownId={own?.playerId} {mostGroove} />
		{/if}
		{#if data.page > 0 || data.board.hasMore}
			<nav aria-label="Pages" class="mt-4 flex justify-center gap-3">
				{#if data.page > 0}
					<Button variant="secondary" size="small" href={addressOf(data.scope, data.page - 1)}>
						Back
					</Button>
				{/if}
				{#if data.board.hasMore}
					<Button variant="secondary" size="small" href={addressOf(data.scope, data.page + 1)}>
						Next
					</Button>
				{/if}
			</nav>
		{/if}
	</div>

	<aside class="lean-right panel scroll-box flex flex-col gap-4">
		{#if data.user && own}
			<h2 class="text-2xl">You</h2>
			<div class="flex items-center gap-4">
				<Avatar
					name={own.playerName}
					badge={data.badges.get(own.playerId)}
					class="size-16 text-3xl"
				/>
				<div class="leading-none">
					<p class="flex items-center gap-2">
						<span class="menu-text neon-text text-6xl">#{own.place}</span>
						<PlaceChange change={own.placeChange} />
					</p>
					<p class="menu-text text-2xl tabular-nums">{formatGroove(own.groove)} Groove</p>
				</div>
			</div>
			<dl class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm tabular-nums">
				<dt class="text-muted">Accuracy</dt>
				<dd>{formatPercent(own.averageAccuracy)}</dd>
				<dt class="text-muted">Plays</dt>
				<dd class="text-right">{own.playCount.toLocaleString('en')}</dd>
				<dt class="text-muted">Ranked plays</dt>
				<dd class="text-right">{own.countingPlays.toLocaleString('en')}</dd>
			</dl>
		{:else if data.user}
			<Button href="/settings/rankings">Join the rankings</Button>
		{:else}
			<Button href="/sign-in?next=/settings/rankings">Join the rankings</Button>
		{/if}
		<div class="flex flex-wrap gap-2">
			{#if data.user}
				<Button variant="secondary" size="small" href="/friends">Friends</Button>
			{/if}
			{#if own}
				<Button variant="secondary" size="small" href="/settings/rankings">Settings</Button>
			{/if}
			<Button variant="ghost" size="small" href="/rankings/how-it-works">How it works</Button>
		</div>
	</aside>
</div>
