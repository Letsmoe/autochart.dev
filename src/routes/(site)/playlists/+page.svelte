<!-- @component Playlists as a grid: everybody's public ones, searchable, or the visitor's own. -->
<script lang="ts">
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import PlaylistDialog from '#lib/components/site/PlaylistDialog.svelte';
	import PlaylistTile from '#lib/components/site/PlaylistTile.svelte';
	import { Button, Field, PageNumbers } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let creating = $state(false);
	let tabs = $derived([
		{ address: resolve('playlists'), label: 'Everyone', isShown: !data.showsOwn },
		{ address: resolve('playlists?show=mine'), label: 'Yours', isShown: data.showsOwn }
	]);
	let emptyText = $derived.by(() => {
		if (data.showsOwn) return 'No playlists yet.';
		if (data.text) return 'No playlist matches.';
		return 'No public playlists yet.';
	});

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/playlists?${parameters}`;
	}
</script>

<PageTitle title="Playlists" />

<div class="mb-4 flex shrink-0 flex-wrap items-end gap-2">
	{#if data.user}
		<nav aria-label="Playlists" class="flex gap-2">
			{#each tabs as { address, label, isShown } (label)}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- one of `tabs` -->
				<a
					href={address}
					aria-current={isShown ? 'page' : undefined}
					class="menu-text glow press rounded-md px-4 pt-2 pb-1.5 text-xl text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink"
				>
					{label}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/each}
		</nav>
	{/if}
	<div class="ml-auto flex flex-wrap items-end gap-2">
		{#if !data.showsOwn}
			<form method="get" role="search" class="flex items-end gap-2" data-sveltekit-keepfocus>
				<Field label="Search" name="q" type="search" value={data.text} />
				<Button type="submit" size="small">Search</Button>
			</form>
		{/if}
		{#if data.user}
			<Button variant="danger" size="small" onclick={() => (creating = true)}>
				<PlusIcon weight="bold" class="size-4" aria-hidden="true" />
				New playlist
			</Button>
		{/if}
	</div>
</div>

<div class="fills grid grid-cols-1">
	<div class="scroll-box">
		{#if data.playlists.length > 0}
			<ul
				aria-label="Playlists"
				class="grid grid-cols-2 gap-4 pt-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
			>
				{#each data.playlists as playlist (playlist.id)}
					<li><PlaylistTile {playlist} showsVisibility={data.showsOwn} /></li>
				{/each}
			</ul>
		{:else}
			<p class="panel text-muted">{emptyText}</p>
		{/if}
	</div>
</div>
<PageNumbers page={data.page} pageCount={data.pageCount} address={pageAddress} />

<PlaylistDialog bind:open={creating} onsaved={(id) => goto(resolve(`playlists/${id}`))} />
