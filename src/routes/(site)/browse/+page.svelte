<!-- @component Level search: the filtered list, and on wide screens the chosen level beside it. -->
<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { page } from '$app/state';
	import ChosenLevel from '#lib/components/site/ChosenLevel.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import SearchForm from '#lib/components/site/SearchForm.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** From this width on the chosen level shows beside the list. */
	const besideList = '(min-width: 64rem)';

	let chosenId = $state('');
	let chosen = $derived(data.levels.find((level) => level.id === chosenId) || data.levels[0]);

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/browse?${parameters}`;
	}

	/** On small screens, and for a new tab, the row stays a link. */
	function choose(event: MouseEvent, id: string): void {
		const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
		if (elsewhere || !window.matchMedia(besideList).matches) return;
		event.preventDefault();
		chosenId = id;
	}
</script>

<PageTitle title="Browse" />

<!-- Leaning panels reach further down than they are laid out, hence the room below -->
<div
	class="room fills grid grid-cols-1 items-start gap-6 [--eye-height:35%] [--lean:9deg] lg:grid-cols-[1.05fr_1fr] fit:pb-6"
>
	<div class="lean-left flex min-w-0 flex-col gap-3">
		<SearchForm filters={data.filters} stages={data.stages} />
		{#if data.levels.length > 0}
			<ul aria-label="Levels" class="panel scroll-box flex flex-col gap-1 p-2!">
				{#each data.levels as level (level.id)}
					<li>
						<LevelRow
							{level}
							chosen={level === chosen}
							onclick={(event: MouseEvent) => choose(event, level.id)}
						/>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="panel text-muted">No level matches. Try fewer filters.</p>
		{/if}
		<nav aria-label="Pages" class="flex shrink-0 justify-center gap-3">
			{#if data.filters.page > 1}
				<Button variant="secondary" href={pageAddress(data.filters.page - 1)}>Previous</Button>
			{/if}
			{#if data.hasNextPage}
				<Button variant="secondary" href={pageAddress(data.filters.page + 1)}>Next</Button>
			{/if}
		</nav>
	</div>
	{#if chosen}
		<div class="lean-right flex min-w-0 flex-col max-lg:hidden">
			{#key chosen.id}
				<ChosenLevel level={chosen} />
			{/key}
		</div>
	{/if}
</div>
