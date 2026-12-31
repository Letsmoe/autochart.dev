<!-- @component The public levels that use a saber, stage, shape or pattern, on its page. -->
<script lang="ts">
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import { PageNumbers } from '#lib/components/ui/index.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import type { WorkshopKind } from '#lib/shared/workshop.ts';

	interface Props {
		kind: WorkshopKind;
		usage: { levels: LevelCard[]; total: number; page: number; pageCount: number };
	}

	let { kind, usage }: Props = $props();

	let title = $derived.by(() => {
		if (usage.total === 0) return 'Used in levels';
		if (usage.total === 1) return 'Used in 1 level';
		return `Used in ${usage.total.toLocaleString('en')} levels`;
	});
</script>

<section class="panel flex flex-col gap-3 p-3!" aria-labelledby="used-heading">
	<h2 id="used-heading" class="px-1 pt-1 text-2xl">{title}</h2>
	{#if usage.total === 0}
		<p class="px-1 pb-1 text-muted">No public level uses this {kind} yet.</p>
	{:else}
		<ul class="flex flex-col gap-1">
			{#each usage.levels as level (level.id)}
				<li><LevelRow {level} byline="by {level.ownerName}" /></li>
			{/each}
		</ul>
		<PageNumbers
			page={usage.page}
			pageCount={usage.pageCount}
			address={(page) => `?page=${page}`}
		/>
	{/if}
</section>
