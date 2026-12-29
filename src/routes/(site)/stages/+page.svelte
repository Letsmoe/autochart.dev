<!-- @component The stages players shared. -->
<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import StageCard from '#lib/stages/StageCard.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	function pageAddress(pageNumber: number): string {
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.set('page', String(pageNumber));
		return `/stages?${parameters}`;
	}
</script>

<PageTitle title="Stages" />

<div class="room fills flex min-w-0 flex-col gap-3 fit:pb-6">
	<form
		method="get"
		action="/stages"
		role="search"
		class="panel flex w-full flex-wrap items-end gap-2 p-3!"
		data-sveltekit-keepfocus
	>
		<Field
			label="Search"
			name="query"
			type="search"
			placeholder="Name of a stage"
			value={data.search.text}
			class="min-w-40 flex-1"
		/>
		<Button type="submit">Search</Button>
	</form>
	<div class="panel scroll-box w-full">
		{#if data.stages.length === 0}
			<p class="text-muted">No stage found.</p>
		{/if}
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.stages as stage (stage.id)}
				<li>
					<a href={resolve(`stages/${stage.id}`)} class="glow press block rounded-lg">
						<StageCard {stage} note="by {stage.ownerName}" />
					</a>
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
