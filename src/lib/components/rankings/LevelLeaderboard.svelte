<!-- @component The best plays of one difficulty of a level, for everybody, among friends or in one's country. -->
<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import { Button, Dialog, Field, Select, showToast } from '#lib/components/ui/index.ts';
	import { send } from '#lib/components/site/siteRequest.ts';
	import type { BoardScope, ChartBoard, ChartPlace } from '#lib/shared/rankings/boards.ts';
	import CountryFlag from './CountryFlag.svelte';
	import { formatPercent } from './numbers';
	import ShareScoreDialog from './ShareScoreDialog.svelte';

	interface Props {
		levelId: string;
		difficulty: { characteristic: string; name: string };
		signedIn: boolean;
		onwatch: (place: ChartPlace) => void;
		/** Missing where no clips can be made. */
		onclip?: (place: ChartPlace) => void;
	}

	let { levelId, difficulty, signedIn, onwatch, onclip }: Props = $props();

	let scope = $state<BoardScope>('everyone');
	// Begins at the top again for another difficulty or other players
	let page = $derived.by(() => {
		void [levelId, difficulty, scope];
		return 0;
	});
	let reported = $state.raw<ChartPlace>();
	let reportText = $state('');
	let shared = $state.raw<ChartPlace>();
	let board = $derived(load(levelId, difficulty, scope, page));

	const scopeOptions = [
		{ value: 'everyone', label: 'Everyone' },
		{ value: 'friends', label: 'Friends' },
		{ value: 'country', label: 'My country' }
	];

	async function load(
		id: string,
		{ characteristic, name }: Props['difficulty'],
		shownScope: BoardScope,
		shownPage: number
	): Promise<ChartBoard | undefined> {
		if (!browser) return undefined;
		const query = new URLSearchParams({
			characteristic,
			difficulty: name,
			scope: shownScope,
			page: String(shownPage)
		});
		const response = await fetch(`/api/levels/${id}/leaderboard?${query}`);
		if (!response.ok) return undefined;
		return (await response.json()) as ChartBoard;
	}

	async function sendReport(event: SubmitEvent) {
		event.preventDefault();
		if (!reported) return;
		const body = { text: reportText };
		const response = await send('POST', `/api/plays/${reported.playId}/report`, body);
		if (!response) return;
		reported = undefined;
		reportText = '';
		showToast('Thank you. A person will look at it.', 'success');
	}
</script>

{#snippet placeRow(place: ChartPlace, isOwn: boolean)}
	<li
		class={[
			'grid grid-cols-[2.2rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-md px-2 py-1.5',
			isOwn ? 'bg-hand-right-strong/35' : 'odd:bg-white/4'
		]}
	>
		<span class="menu-text text-xl text-muted tabular-nums">{place.place}</span>
		<span class="min-w-0">
			<a
				href={resolve(`users/${place.playerId}`)}
				class="flex min-w-0 items-center gap-1.5 no-underline"
			>
				{#if place.country}<CountryFlag country={place.country} class="scale-90" />{/if}
				<span class="truncate">{place.playerName}</span>
			</a>
			<span class="block truncate text-xs text-muted">
				{#if place.isBeingChecked}
					being checked
				{:else if place.groove > 0}
					{place.groove.toFixed(0)} groove
				{:else}
					{place.score.toLocaleString('en')}
				{/if}
				{#if place.hasReplay}
					· <button
						type="button"
						class="text-link cursor-pointer"
						aria-label="Watch the play of {place.playerName}"
						onclick={() => onwatch(place)}
					>
						watch
					</button>
				{/if}
				{#if onclip && place.hasReplay}
					· <button
						type="button"
						class="text-link cursor-pointer"
						aria-label="Clip of the play of {place.playerName}"
						onclick={() => onclip(place)}
					>
						clip
					</button>
				{/if}
				{#if isOwn && place.hasReplay}
					· <button type="button" class="text-link cursor-pointer" onclick={() => (shared = place)}>
						dare a friend
					</button>
				{/if}
				{#if signedIn && !isOwn}
					· <button
						type="button"
						class="cursor-pointer hover:text-ink"
						aria-label="Report the play of {place.playerName}"
						onclick={() => (reported = place)}
					>
						report
					</button>
				{/if}
			</span>
		</span>
		<span class="menu-text text-xl tabular-nums">{formatPercent(place.accuracy)}</span>
	</li>
{/snippet}

<section class="panel" aria-labelledby="leaderboard-heading">
	<div class="mb-2 flex items-center justify-between gap-3">
		<h2 id="leaderboard-heading" class="text-2xl">Leaderboard</h2>
		{#if signedIn}
			<Select label="Players" hiddenLabel compact options={scopeOptions} bind:value={scope} />
		{/if}
	</div>
	{#await board}
		<p class="text-sm text-muted" role="status">Loading…</p>
	{:then found}
		{#if found}
			<p class="mb-2 text-sm text-muted">
				<strong class="text-ink">{found.stars.toFixed(1)} stars</strong>
				{#if found.isBeingChecked}
					· being checked, no groove yet
				{:else if !found.isRanked}
					· <a href={resolve('rankings/how-it-works')} class="text-link">not ranked yet</a>
				{/if}
			</p>
			{#if found.places.length === 0}
				<p class="text-sm text-muted">No scores yet. Be the first.</p>
			{:else}
				<ol>
					{#each found.places as place (place.playId)}
						{@render placeRow(place, place.playId === found.own?.playId)}
					{/each}
				</ol>
				{#if found.own && !found.places.some(({ playId }) => playId === found.own?.playId)}
					<ol class="mt-2 border-t border-white/10 pt-2">
						{@render placeRow(found.own, true)}
					</ol>
				{/if}
			{/if}
			{#if page > 0 || found.hasMore}
				<div class="mt-3 flex justify-between gap-2">
					<Button variant="ghost" size="small" disabled={page === 0} onclick={() => page--}>
						Better
					</Button>
					<Button variant="ghost" size="small" disabled={!found.hasMore} onclick={() => page++}>
						Next
					</Button>
				</div>
			{/if}
		{:else}
			<p class="text-sm text-muted">There is no leaderboard for this level yet.</p>
		{/if}
	{:catch}
		<p class="text-sm text-muted">The leaderboard could not be loaded.</p>
	{/await}
</section>

<Dialog
	bind:open={() => reported !== undefined, () => (reported = undefined)}
	title="Report the play of {reported?.playerName}"
>
	<form class="flex flex-col gap-4" onsubmit={sendReport}>
		<Field label="What looks wrong?" multiline maxlength={500} required bind:value={reportText} />
		<Button type="submit" class="self-end">Send</Button>
	</form>
</Dialog>

<ShareScoreDialog bind:play={shared} />
