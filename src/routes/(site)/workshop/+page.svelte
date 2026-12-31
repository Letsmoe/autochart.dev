<!-- @component Sabers, stages, patterns and shapes in one list, and on wide screens the chosen one beside it. -->
<script lang="ts">
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field, PageNumbers, Select } from '#lib/components/ui/index.ts';
	import UploadChoice from '#lib/components/workshop/UploadChoice.svelte';
	import WorkshopPreview from '#lib/components/workshop/WorkshopPreview.svelte';
	import WorkshopTile from '#lib/components/workshop/WorkshopTile.svelte';
	import { stageInfo } from '#lib/preview/stages/catalog.ts';
	import type { Maker } from '#lib/shared/profiles.ts';
	import {
		countsDownloads,
		workshopKinds,
		workshopNames,
		type WorkshopItem,
		type WorkshopKind
	} from '#lib/shared/workshop.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** From this width on the chosen one shows beside the list. */
	const besideList = '(min-width: 64rem)';
	const sortOptions = [
		{ value: 'new', label: 'Newest' },
		{ value: 'downloads', label: 'Most downloaded' }
	];

	let makerOptions = $derived.by(() => {
		const options = [
			{ value: '', label: 'Everyone' },
			{ value: 'players', label: 'Players' },
			{ value: 'autochart', label: 'AutoChart' }
		];
		if (data.user) options.push({ value: 'mine', label: 'Me' });
		return options;
	});
	let stageOptions = $derived([
		{ value: '', label: 'Any' },
		...data.stages.map((name) => ({ value: name, label: stageInfo(name).displayName }))
	]);
	let total = $derived(workshopKinds.reduce((sum, kind) => sum + data.counts[kind], 0));
	let chips = $derived([
		{ kind: '' as const, label: 'All', count: total },
		...workshopKinds.map((kind) => ({
			kind,
			label: workshopNames[kind].many,
			count: data.counts[kind]
		}))
	]);

	let chosenKey = $state('');
	let chosen = $derived(data.items.find((item) => keyOf(item) === chosenKey) || data.items[0]);

	function keyOf({ kind, id }: WorkshopItem): string {
		return `${kind} ${id}`;
	}

	function makerOf({ ownerId }: WorkshopItem): Maker | undefined {
		if (!ownerId) return undefined;
		return data.makers[ownerId];
	}

	/** The search stays; filters that only this kind has do not. */
	function kindAddress(kind: WorkshopKind | ''): `workshop?${string}` {
		const parameters = new SvelteURLSearchParams();
		if (kind) parameters.set('type', kind);
		if (data.filters.text) parameters.set('query', data.filters.text);
		if (data.filters.maker) parameters.set('maker', data.filters.maker);
		return `workshop?${parameters}`;
	}

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/workshop?${parameters}`;
	}

	function submitFilters(event: Event & { currentTarget: HTMLSelectElement }): void {
		event.currentTarget.form?.requestSubmit();
	}

	/** On small screens, and for a new tab, the tile stays a link. */
	function choose(event: MouseEvent, item: WorkshopItem): void {
		const elsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
		if (elsewhere || !window.matchMedia(besideList).matches) return;
		event.preventDefault();
		chosenKey = keyOf(item);
	}
</script>

<PageTitle title="Workshop" />

<!-- Leaning panels reach further down than they are laid out, hence the room below -->
<div
	class="room fills grid grid-cols-1 items-start gap-6 [--eye-height:35%] [--lean:9deg] lg:grid-cols-[1.05fr_1fr] fit:pb-6"
>
	<div class="lean-left flex min-w-0 flex-col gap-3">
		<div class="panel flex flex-col gap-3 p-3!">
			<nav aria-label="Kinds" class="flex flex-wrap gap-1.5 max-sm:gap-1">
				{#each chips as { kind, label, count } (kind)}
					<a
						href={resolve(kindAddress(kind))}
						data-sveltekit-noscroll
						aria-current={data.filters.kind === kind ? 'true' : undefined}
						class={[
							'menu-text glow press rounded-md border px-3 pt-2 pb-1.5 text-xl no-underline max-sm:px-2 max-sm:text-lg',
							data.filters.kind === kind
								? 'lit border-transparent'
								: 'border-white/12 bg-raised/60 text-ink hover:border-hand-right'
						]}
					>
						{label}
						<span
							class={[
								'text-base tabular-nums max-sm:hidden',
								data.filters.kind !== kind && 'text-muted'
							]}
						>
							{count}
						</span>
					</a>
				{/each}
			</nav>
			<!-- A plain GET form: the address holds the search -->
			<form
				method="get"
				action="/workshop"
				role="search"
				class="flex flex-wrap items-end gap-2"
				data-sveltekit-keepfocus
				data-sveltekit-noscroll
			>
				{#if data.filters.kind}
					<input type="hidden" name="type" value={data.filters.kind} />
				{/if}
				<div class="flex min-w-56 flex-1 items-end gap-2">
					<Field
						label="Search"
						name="query"
						type="search"
						placeholder="Name, maker or tag"
						value={data.filters.text}
						class="min-w-0 flex-1"
					/>
					<Button type="submit" title="Search">
						<MagnifyingGlassIcon weight="bold" class="size-6" aria-hidden="true" />
						<span class="sr-only">Search</span>
					</Button>
				</div>
				<div class="flex min-w-0 gap-2 max-sm:w-full max-sm:*:min-w-0 max-sm:*:flex-1">
					<Select
						label="Made by"
						name="maker"
						options={makerOptions}
						value={data.filters.maker}
						onchange={submitFilters}
					/>
					{#if data.filters.kind === 'stage'}
						<Select
							label="Built on"
							name="stage"
							options={stageOptions}
							value={data.filters.stage}
							onchange={submitFilters}
						/>
					{/if}
					{#if countsDownloads(data.filters.kind)}
						<Select
							label="Sort by"
							name="sort"
							options={sortOptions}
							value={data.filters.sort}
							onchange={submitFilters}
						/>
					{/if}
				</div>
			</form>
		</div>
		{#if data.items.length > 0}
			<div class="panel scroll-box p-3!">
				<ul aria-label="Workshop" class="grid grid-cols-2 gap-2 sm:grid-cols-3">
					{#each data.items as item (keyOf(item))}
						<li>
							<WorkshopTile
								{item}
								maker={makerOf(item)}
								namesKind={data.filters.kind === ''}
								chosen={item === chosen}
								onclick={(event: MouseEvent) => choose(event, item)}
							/>
						</li>
					{/each}
				</ul>
			</div>
		{:else}
			<p class="panel text-muted">Nothing here matches. Try fewer filters.</p>
		{/if}
		<PageNumbers page={data.page} pageCount={data.pageCount} address={pageAddress} />
	</div>
	<div class="lean-right flex min-w-0 flex-col gap-3">
		{#if chosen}
			<div class="flex min-h-0 flex-col max-lg:hidden">
				<WorkshopPreview item={chosen} maker={makerOf(chosen)} userId={data.user?.id} />
			</div>
		{/if}
		<div class="flex shrink-0 flex-col"><UploadChoice /></div>
	</div>
</div>
