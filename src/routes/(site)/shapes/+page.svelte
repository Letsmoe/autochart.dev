<!-- @component The shapes for light shows that players published, and the visitor's own. -->
<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { page } from '$app/state';
	import ShapeTile from '#lib/components/sabers/ShapeTile.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import type { SaberCard } from '#lib/shared/sabers.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const visibilityNames = { draft: 'Draft', unlisted: 'Unlisted', public: 'Public' } as const;
	const sortOptions = [
		{ value: 'new', label: 'Newest' },
		{ value: 'downloads', label: 'Most downloaded' }
	];

	let isFirstPage = $derived(data.search.text === '' && data.search.page === 0);

	function makerOf({ ownerName }: SaberCard): string {
		return `by ${ownerName}`;
	}

	function stateOf(shape: SaberCard): string {
		if (shape.takenDown) return 'Taken down by a notice';
		if (shape.moderation !== 'visible') return `${shape.moderation} by a moderator`;
		return visibilityNames[shape.visibility];
	}

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/shapes?${parameters}`;
	}
</script>

<PageTitle title="Shapes" back="/sabers" />

{#snippet list(name: string, shapes: SaberCard[], noteOf: (shape: SaberCard) => string)}
	<section aria-label={name}>
		<h2 class="mb-2 text-2xl">{name}</h2>
		<ul class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
			{#each shapes as shape (shape.id)}
				<li><ShapeTile id={shape.id} title={shape.title} note={noteOf(shape)} /></li>
			{/each}
		</ul>
	</section>
{/snippet}

<div class="fills flex flex-col gap-3 fit:pb-6">
	<!-- A plain GET form: the address holds the search -->
	<form
		method="get"
		action="/shapes"
		role="search"
		class="panel flex shrink-0 flex-wrap items-end gap-2 p-3!"
		data-sveltekit-keepfocus
	>
		<Field
			label="Search"
			name="query"
			type="search"
			placeholder="Name of a shape"
			value={data.search.text}
			class="min-w-40 flex-1"
		/>
		<Select label="Sort by" name="sort" options={sortOptions} value={data.search.sort} />
		<Button type="submit">Search</Button>
	</form>
	<div class="panel scroll-box flex flex-col gap-5">
		{#if isFirstPage && data.mine.length > 0}
			{@render list('Yours', data.mine, stateOf)}
		{/if}
		{#if data.found.length > 0}
			{@render list('By players', data.found, makerOf)}
		{:else if isFirstPage}
			<p class="text-muted">Players have not published any shapes yet.</p>
		{:else}
			<p class="text-muted">No shape matches.</p>
		{/if}
	</div>
	<nav aria-label="Pages" class="flex shrink-0 justify-center gap-3">
		{#if data.search.page > 0}
			<Button variant="secondary" href={pageAddress(data.search.page - 1)}>Previous</Button>
		{/if}
		{#if data.hasMore}
			<Button variant="secondary" href={pageAddress(data.search.page + 1)}>Next</Button>
		{/if}
	</nav>
	<section class="panel flex shrink-0 flex-wrap items-center gap-4" aria-label="Your own shape">
		<p class="min-w-48 flex-1 text-sm text-muted">
			Shapes are 3D models for the light shows of levels. Made one yourself? Share it, and mappers
			can use it.
		</p>
		<Button href="/shapes/publish">Publish a shape</Button>
	</section>
</div>
