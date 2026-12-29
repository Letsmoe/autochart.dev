<!-- @component Searching the stages others shared. -->
<script lang="ts">
	import ArrowSquareOutIcon from 'phosphor-svelte/lib/ArrowSquareOutIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import type { StageSummary } from '#lib/shared/stages.ts';
	import StageCard from '#lib/stages/StageCard.svelte';
	import { searchSharedStages } from '#lib/stages/stageStore.svelte.ts';
	import StageCardButton from './StageCardButton.svelte';

	interface Props {
		onuse: (stage: StageSummary) => void;
	}

	let { onuse }: Props = $props();

	let query = $state('');
	let page = $state(0);
	let found = $state.raw<StageSummary[]>([]);
	let hasMore = $state(false);
	let isLoaded = $state(false);

	async function search(wanted: number): Promise<void> {
		const answer = await searchSharedStages(query, wanted);
		if (answer === undefined) {
			return;
		}
		[found, hasMore, page, isLoaded] = [answer.stages, answer.hasMore, wanted, true];
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		void search(0);
	}

	onMount(() => void search(0));
</script>

<form role="search" class="flex items-end gap-2" onsubmit={submit}>
	<Field label="Search" type="search" placeholder="Name" bind:value={query} class="grow" />
	<Button type="submit" size="small">Search</Button>
</form>
{#if isLoaded && found.length === 0}
	<p class="text-sm text-muted">No stage found.</p>
{/if}
<ul class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
	{#each found as stage (stage.id)}
		<li>
			<StageCard {stage} note="by {stage.ownerName}">
				{#snippet buttons()}
					<a
						href={resolve(`stages/${stage.id}`)}
						target="_blank"
						class="glow press grid size-7 place-items-center rounded-md bg-raised/80"
						aria-label="Page of {stage.name}"
						title="Open its page"
					>
						<ArrowSquareOutIcon weight="bold" aria-hidden="true" />
					</a>
					<StageCardButton label="Use {stage.name}" onclick={() => onuse(stage)}>
						<PlusIcon weight="bold" aria-hidden="true" />
					</StageCardButton>
				{/snippet}
			</StageCard>
		</li>
	{/each}
</ul>
{#if page > 0 || hasMore}
	<div class="flex justify-center gap-2">
		{#if page > 0}
			<Button variant="secondary" size="small" onclick={() => search(page - 1)}>Previous</Button>
		{/if}
		{#if hasMore}
			<Button variant="secondary" size="small" onclick={() => search(page + 1)}>Next</Button>
		{/if}
	</div>
{/if}
