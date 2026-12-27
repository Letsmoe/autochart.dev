<!-- @component The search field and filters of the browse page. -->
<script lang="ts">
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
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
			sort: string;
		};
		stages: string[];
	}

	let { filters, stages }: Props = $props();

	const difficultyOptions = [
		{ value: '', label: 'Any' },
		...difficultyNames.map((name) => ({ value: name, label: difficultyLabel(name) }))
	];
	const sortOptions = [
		{ value: 'recommended', label: 'Recommended' },
		{ value: 'new', label: 'Newest' },
		{ value: 'popular', label: 'Most popular' }
	];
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
		<Select label="Sort by" name="sort" options={sortOptions} value={filters.sort} />
		<Button type="submit">Search</Button>
	</div>
	<details class="mt-2">
		<summary class="cursor-pointer text-sm font-semibold text-muted">More filters</summary>
		<div class="mt-3 grid gap-3 sm:grid-cols-2">
			<Select
				label="Difficulty"
				name="difficulty"
				options={difficultyOptions}
				value={filters.difficulty}
			/>
			<Select label="Stage" name="stage" options={stageOptions} value={filters.stage} />
			<Field
				label="Notes per second from"
				name="minimumSpeed"
				type="number"
				min="0"
				step="0.1"
				value={filters.minimumNotesPerSecond}
			/>
			<Field
				label="Notes per second to"
				name="maximumSpeed"
				type="number"
				min="0"
				step="0.1"
				value={filters.maximumNotesPerSecond}
			/>
			<Field label="Tags" name="tags" placeholder="rock, fun" value={filters.tags.join(', ')} />
		</div>
	</details>
</form>
