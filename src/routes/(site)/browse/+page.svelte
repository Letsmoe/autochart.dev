<!-- @component Level search: the filtered list, and on wide screens the chosen level beside it. -->
<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { page } from '$app/state';
	import ChosenLevel from '#lib/components/site/ChosenLevel.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import OpenLevelCard from '#lib/components/site/OpenLevelCard.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import RightForYou from '#lib/components/site/RightForYou.svelte';
	import SearchForm from '#lib/components/site/SearchForm.svelte';
	import { difficultyKey } from '#lib/shared/rankings/ownDifficulty.ts';
	import { PageNumbers } from '#lib/components/ui/index.ts';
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

	let suggestion = $derived.by(() => {
		if (!data.rightForYou) return undefined;
		const { nextSteps, comfortable } = data.rightForYou;
		return [...nextSteps, ...comfortable].find(({ level }) => level.id === chosen?.id);
	});

	/** The suggested difficulty, or else the first. */
	let chosenDifficulty = $derived.by(() => {
		if (!suggestion) return 0;
		const wanted = difficultyKey({
			characteristic: suggestion.characteristic,
			name: suggestion.difficulty
		});
		const found = chosen.difficulties.findIndex((known) => difficultyKey(known) === wanted);
		return Math.max(0, found);
	});

	let filters = $derived.by(() => {
		if (data.rightForYou) return { ...data.filters, sort: 'rightForYou' };
		return data.filters;
	});

	/** On small screens, and for a new tab, the row stays a link. */
	function choose(event: MouseEvent, id: string): void {
		const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
		if (elsewhere || !window.matchMedia(besideList).matches) return;
		event.preventDefault();
		chosenId = id;
	}
</script>

<PageTitle title="Browse" />

{#snippet search()}
	<SearchForm
		{filters}
		stages={data.stages}
		offersRightForYou={data.user !== undefined}
		isUnfinished={data.openLevels !== undefined}
	/>
{/snippet}

{#if data.openLevels}
	<div class="fills flex flex-col gap-3">
		<div class="w-full">{@render search()}</div>
		{#if data.openLevels.length > 0}
			<ul
				aria-label="Unfinished levels"
				class="scroll-box grid w-full grid-cols-1 gap-3 md:grid-cols-2"
			>
				{#each data.openLevels as level (level.id)}
					<li><OpenLevelCard {level} /></li>
				{/each}
			</ul>
		{:else}
			<p class="panel text-muted">Nobody shows an unfinished level like this right now.</p>
		{/if}
		<PageNumbers page={data.page} pageCount={data.pageCount} address={pageAddress} />
	</div>
{:else}
	<!-- Leaning panels reach further down than they are laid out, hence the room below -->
	<div
		class="room fills grid grid-cols-1 items-start gap-6 [--eye-height:35%] [--lean:9deg] lg:grid-cols-[1.05fr_1fr] fit:pb-6"
	>
		<div class="lean-left flex min-w-0 flex-col gap-3">
			{@render search()}
			{#if data.rightForYou}
				<RightForYou {...data.rightForYou} chosenId={chosen?.id} onchoose={choose} />
			{:else if data.levels.length > 0}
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
			<PageNumbers page={data.page} pageCount={data.pageCount} address={pageAddress} />
		</div>
		{#if chosen}
			<div class="lean-right flex min-w-0 flex-col max-lg:hidden">
				{#key `${chosen.id} ${chosenDifficulty}`}
					<ChosenLevel level={chosen} fits={data.fits[chosen.id]} start={chosenDifficulty} />
				{/key}
			</div>
		{/if}
	</div>
{/if}
