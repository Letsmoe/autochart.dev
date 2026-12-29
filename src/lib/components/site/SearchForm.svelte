<!-- @component The search field and filters of the browse page. -->
<script lang="ts">
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import { untrack } from 'svelte';
	import { Button, Checkbox, Field, Select, TagInput } from '#lib/components/ui/index.ts';
	import { difficultyNames } from '#lib/shared/catalogue.ts';
	import { difficultyLabel } from './formatting';

	interface Props {
		filters: {
			text: string;
			difficulty: string;
			minimumNotesPerSecond: number | undefined;
			maximumNotesPerSecond: number | undefined;
			tags: string[];
			stage: string;
			handmade: boolean;
			sort: string;
		};
		stages: string[];
		offersRightForYou: boolean;
		/** Unfinished levels have neither numbers nor a stage to filter or sort by. */
		isUnfinished: boolean;
	}

	let { filters, stages, offersRightForYou, isUnfinished }: Props = $props();

	const areaId = $props.id();
	const speedLimits = { type: 'number', min: 0, step: 0.1, class: 'control min-w-0' };

	let isOpen = $state(untrack(() => isUnfinished));
	let activeCount = $derived(
		[
			isUnfinished,
			filters.difficulty,
			filters.stage,
			filters.tags.length > 0,
			filters.minimumNotesPerSecond !== undefined || filters.maximumNotesPerSecond !== undefined,
			filters.handmade
		].filter(Boolean).length
	);

	function toggle(): void {
		isOpen = !isOpen;
	}

	const stateOptions = [
		{ value: '', label: 'Finished' },
		{ value: 'unfinished', label: 'Unfinished' }
	];
	let shownState = $derived.by(() => {
		if (isUnfinished) return 'unfinished';
		return '';
	});

	const difficultyOptions = [
		{ value: '', label: 'Any' },
		...difficultyNames.map((name) => ({ value: name, label: difficultyLabel(name) }))
	];
	const usualSortOptions = [
		{ value: 'recommended', label: 'Recommended' },
		{ value: 'new', label: 'Newest' },
		{ value: 'popular', label: 'Most popular' }
	];
	let sortOptions = $derived.by(() => {
		if (!offersRightForYou) return usualSortOptions;
		return [...usualSortOptions, { value: 'rightForYou', label: 'Right for you' }];
	});
	let stageOptions = $derived([
		{ value: '', label: 'Any' },
		...stages.map((stage) => ({ value: stage, label: stage.replace('Environment', '') }))
	]);
</script>

<!-- A plain GET form: the address holds the search -->
<form method="get" action="/browse" role="search" class="panel p-3!" data-sveltekit-keepfocus>
	<div class="flex flex-wrap items-end gap-2">
		<Field
			label="Search"
			name="q"
			type="search"
			placeholder="Song, artist, mapper or tag"
			value={filters.text}
			class="min-w-48 flex-1"
		/>
		<Button type="submit" title="Search">
			<MagnifyingGlassIcon weight="bold" class="size-6" aria-hidden="true" />
			<span class="sr-only">Search</span>
		</Button>
		<div class="flex items-end gap-2 max-sm:w-full">
			{#if !isUnfinished}
				<Select
					label="Sort by"
					name="sort"
					options={sortOptions}
					value={filters.sort}
					class="min-w-0 max-sm:flex-1"
				/>
			{/if}
			<Button variant="secondary" aria-expanded={isOpen} aria-controls={areaId} onclick={toggle}>
				<SlidersHorizontalIcon weight="bold" class="size-6" aria-hidden="true" />
				Filters
				{#if activeCount > 0}
					<span class="count">{activeCount}<span class="sr-only"> on</span></span>
				{/if}
			</Button>
		</div>
	</div>
	<div
		id={areaId}
		class={[
			'mt-3 grid-cols-2 items-end gap-x-3 gap-y-3 border-t border-white/10 pt-3 sm:grid-cols-3',
			isOpen ? 'grid' : 'hidden'
		]}
	>
		<Select label="State" name="state" options={stateOptions} value={shownState} />
		<Select
			label="Difficulty"
			name="difficulty"
			options={difficultyOptions}
			value={filters.difficulty}
		/>
		{#if !isUnfinished}
			<Select label="Stage" name="stage" options={stageOptions} value={filters.stage} />
			<TagInput label="Tags" name="tags" placeholder="rock, fun" tags={filters.tags} />
			<fieldset class="min-w-0">
				<legend class="mb-1.5 text-sm font-semibold">Notes per second</legend>
				<span class="flex items-center gap-2">
					<input
						{...speedLimits}
						name="minimumSpeed"
						aria-label="Notes per second from"
						placeholder="from"
						value={filters.minimumNotesPerSecond}
					/>
					<span class="text-muted" aria-hidden="true">–</span>
					<input
						{...speedLimits}
						name="maximumSpeed"
						aria-label="Notes per second to"
						placeholder="to"
						value={filters.maximumNotesPerSecond}
					/>
				</span>
			</fieldset>
			<label class="control flex cursor-pointer items-center gap-2.5 font-semibold">
				<Checkbox name="handmade" value="1" checked={filters.handmade} />
				Made by hand
			</label>
		{/if}
	</div>
</form>

<style>
	.count {
		min-width: 1.5rem;
		border-radius: 999px;
		background-color: var(--color-hand-right);
		padding: 0.1rem 0.4rem 0;
		color: var(--color-night);
		font-size: 1.05rem;
		line-height: 1.4rem;
		text-align: center;
	}
</style>
