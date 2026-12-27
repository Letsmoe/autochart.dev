<!-- @component All sabers: the site's own designs, what players published, and on wide screens the chosen one. -->
<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { page } from '$app/state';
	import SaberColorFields from '#lib/components/sabers/SaberColorFields.svelte';
	import SaberTile from '#lib/components/sabers/SaberTile.svelte';
	import SaberViewer from '#lib/components/sabers/SaberViewer.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import { ownSabers } from '#lib/sabers/ownSabers.ts';
	import type { SaberCard } from '#lib/shared/sabers.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	interface Entry {
		source: 'own' | 'published';
		id: string;
		title: string;
		description: string;
		note: string;
	}

	/** From this width on the chosen saber shows beside the list. */
	const besideList = '(min-width: 64rem)';
	const visibilityNames = { draft: 'Draft', unlisted: 'Unlisted', public: 'Public' } as const;
	const sortOptions = [
		{ value: 'new', label: 'Newest' },
		{ value: 'downloads', label: 'Most downloaded' }
	];

	const designs: Entry[] = ownSabers.map((saber) => ({
		...saber,
		source: 'own',
		note: 'by AutoChart'
	}));
	let isFirstPage = $derived(data.search.text === '' && data.search.page === 0);
	let published = $derived(data.sabers.map((saber) => entryOf(saber, `by ${saber.ownerName}`)));
	let mine = $derived(data.mine.map((saber) => entryOf(saber, stateOf(saber))));
	let shown = $derived.by(() => {
		if (isFirstPage) return [...designs, ...mine, ...published];
		return published;
	});
	let chosenId = $state('');
	let chosen = $derived(shown.find((saber) => saber.id === chosenId) || shown[0]);

	function entryOf({ id, title, description }: SaberCard, note: string): Entry {
		return { source: 'published', id, title, description, note };
	}

	function stateOf(saber: SaberCard): string {
		if (saber.takenDown) return 'Taken down by a notice';
		if (saber.moderation !== 'visible') return `${saber.moderation} by a moderator`;
		return visibilityNames[saber.visibility];
	}

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/sabers?${parameters}`;
	}

	/** On small screens, and for a new tab, the tile stays a link. */
	function choose(event: MouseEvent, id: string): void {
		const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
		if (elsewhere || !window.matchMedia(besideList).matches) return;
		event.preventDefault();
		chosenId = id;
	}
</script>

<PageTitle title="Sabers" />

{#snippet list(name: string, sabers: Entry[])}
	<section aria-label={name}>
		<h2 class="mb-2 text-2xl">{name}</h2>
		<ul class="grid grid-cols-2 gap-2 sm:grid-cols-3">
			{#each sabers as saber (saber.id)}
				<li>
					<SaberTile
						{saber}
						title={saber.title}
						note={saber.note}
						chosen={saber.id === chosen.id}
						onclick={(event: MouseEvent) => choose(event, saber.id)}
					/>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<!-- Leaning panels reach further down than they are laid out, hence the room below -->
<div
	class="room fills grid grid-cols-1 items-start gap-6 [--eye-height:35%] [--lean:9deg] lg:grid-cols-[1.05fr_1fr] fit:pb-6"
>
	<div class="lean-left flex min-w-0 flex-col gap-3">
		<!-- A plain GET form: the address holds the search -->
		<form
			method="get"
			action="/sabers"
			role="search"
			class="panel flex flex-wrap items-end gap-2 p-3!"
			data-sveltekit-keepfocus
		>
			<Field
				label="Search"
				name="query"
				type="search"
				placeholder="Name of a saber"
				value={data.search.text}
				class="min-w-40 flex-1"
			/>
			<Select label="Sort by" name="sort" options={sortOptions} value={data.search.sort} />
			<Button type="submit">Search</Button>
		</form>
		<div class="panel scroll-box flex flex-col gap-5">
			{#if isFirstPage}
				{@render list('By AutoChart', designs)}
				{#if mine.length > 0}{@render list('Yours', mine)}{/if}
			{/if}
			{#if published.length > 0}
				{@render list('By players', published)}
			{:else if isFirstPage}
				<p class="text-muted">Players have not published any sabers yet.</p>
			{:else}
				<p class="text-muted">No saber matches.</p>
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
	</div>
	<div class="lean-right flex min-w-0 flex-col gap-3">
		{#if chosen}
			<section aria-label="Chosen saber" class="panel scroll-box flex flex-col gap-3 max-lg:hidden">
				<div class="menu-text min-w-0">
					<h2 class="truncate pr-2 text-4xl">{chosen.title}</h2>
					<p class="truncate text-lg text-muted">{chosen.note}</p>
				</div>
				<SaberViewer saber={chosen} />
				<SaberColorFields />
				{#if chosen.description}
					<p class="line-clamp-3 text-sm break-words text-muted">{chosen.description}</p>
				{/if}
				<Button variant="secondary" href="/sabers/{chosen.id}">Open</Button>
			</section>
		{/if}
		<section class="panel flex shrink-0 flex-wrap items-center gap-4" aria-label="Your own saber">
			<p class="min-w-48 flex-1 text-sm text-muted">
				Made a saber yourself? Share it, and players choose it right in the game.
			</p>
			<Button variant="ghost" href="/shapes">Shapes for light shows</Button>
			<Button href="/sabers/publish">Publish a saber</Button>
		</section>
	</div>
</div>
