<!-- @component The patterns players shared, to take into the editor. -->
<script lang="ts">
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field, showToast } from '#lib/components/ui/index.ts';
	import PatternPreview from '#lib/patterns/PatternPreview.svelte';
	import { PatternStore } from '#lib/patterns/patternStore.svelte.ts';
	import type { SharedPattern } from '#lib/shared/patterns.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let store: PatternStore | undefined;

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/patterns?${parameters}`;
	}

	async function add(pattern: SharedPattern): Promise<void> {
		store ||= new PatternStore();
		if (await store.adopt(pattern)) {
			showToast('Added. Find it in the editor under Patterns.', 'success');
		}
	}
</script>

<PageTitle title="Patterns" />

<div class="room fills flex min-w-0 flex-col gap-3 fit:pb-6">
	<form
		method="get"
		action="/patterns"
		role="search"
		class="panel flex w-full flex-wrap items-end gap-2 p-3!"
		data-sveltekit-keepfocus
	>
		<Field
			label="Search"
			name="query"
			type="search"
			placeholder="Name or tag"
			value={data.search.text}
			class="min-w-40 flex-1"
		/>
		<Button type="submit">Search</Button>
	</form>
	<div class="panel scroll-box w-full">
		{#if data.patterns.length === 0}
			<p class="text-muted">No pattern found.</p>
		{/if}
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.patterns as pattern (pattern.id)}
				<li class="relative">
					<a
						href={resolve(`patterns/${pattern.id}`)}
						class="glow press block overflow-hidden rounded-xl border border-line bg-night no-underline hover:border-hand-right"
					>
						<PatternPreview content={pattern.content} class="p-2" />
						<span class="block px-3 pt-1 pr-14 pb-2.5">
							<span class="menu-text block truncate pr-1 text-2xl">{pattern.name}</span>
							<span class="block truncate text-sm text-muted">
								{['by ' + pattern.ownerName, ...pattern.tags].join(' · ')}
							</span>
						</span>
					</a>
					{#if pattern.ownerId !== data.user?.id}
						<button
							type="button"
							class="glow press absolute right-3 bottom-3 grid size-9 cursor-pointer place-items-center rounded-md bg-raised hover:bg-hand-right hover:text-night"
							aria-label="Add {pattern.name} to yours"
							title="Add to yours"
							onclick={() => add(pattern)}
						>
							<PlusIcon weight="bold" class="size-5" aria-hidden="true" />
						</button>
					{/if}
				</li>
			{/each}
		</ul>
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
