<!-- @component Searching the patterns others shared, and adding them to one's own. -->
<script lang="ts">
	import ArrowSquareOutIcon from 'phosphor-svelte/lib/ArrowSquareOutIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Field, showToast } from '#lib/components/ui/index.ts';
	import PatternCard from '#lib/patterns/PatternCard.svelte';
	import type { PatternStore } from '#lib/patterns/patternStore.svelte.ts';
	import { asBorrowed, type SharedPattern } from '#lib/shared/patterns.ts';
	import { startPatternDrag } from '../patternDrag';

	interface Props {
		store: PatternStore;
	}

	let { store }: Props = $props();

	let query = $state('');
	let page = $state(0);
	let found = $state.raw<SharedPattern[]>([]);
	let hasMore = $state(false);
	let isLoaded = $state(false);

	async function search(wanted: number): Promise<void> {
		const parameters = new URLSearchParams({ query, page: String(wanted) });
		try {
			const response = await fetch(`/api/patterns/shared?${parameters}`);
			if (!response.ok) {
				throw new Error(`The search answered with ${response.status}.`);
			}
			const answer = (await response.json()) as { patterns: SharedPattern[]; hasMore: boolean };
			[found, hasMore, page, isLoaded] = [answer.patterns, answer.hasMore, wanted, true];
		} catch {
			showToast('The patterns could not be loaded.', 'error');
		}
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		void search(0);
	}

	/** As somebody else's, so that it does not count as the visitor's own work. */
	async function add(pattern: SharedPattern): Promise<void> {
		if (await store.adopt(pattern)) {
			showToast(`“${pattern.name}” is one of yours now.`, 'success');
		}
	}

	onMount(() => void search(0));
</script>

<form role="search" class="flex items-end gap-2" onsubmit={submit}>
	<Field label="Search" type="search" placeholder="Name or tag" bind:value={query} class="grow" />
	<Button type="submit" size="small">Search</Button>
</form>
{#if isLoaded && found.length === 0}
	<p class="text-sm text-muted">No pattern found.</p>
{/if}
<ul class="flex flex-col gap-2">
	{#each found as pattern (pattern.id)}
		<li>
			<PatternCard
				name={pattern.name}
				content={pattern.content}
				note="by {pattern.ownerName}"
				action="Add"
				draggable="true"
				ondragstart={(event: DragEvent) =>
					startPatternDrag(event, {
						content: asBorrowed(pattern.content),
						sharedId: pattern.id
					})}
				onclick={() => add(pattern)}
			>
				{#snippet buttons()}
					<a
						href={resolve(`patterns/${pattern.id}`)}
						target="_blank"
						class="glow press grid size-7 place-items-center rounded-md bg-raised/80"
						aria-label="Page of {pattern.name}"
						title="Open its page"
					>
						<ArrowSquareOutIcon weight="bold" aria-hidden="true" />
					</a>
					<button
						type="button"
						class="glow press grid size-7 cursor-pointer place-items-center rounded-md bg-raised/80"
						aria-label="Add {pattern.name} to yours"
						title="Add to yours"
						onclick={() => add(pattern)}
					>
						<PlusIcon weight="bold" aria-hidden="true" />
					</button>
				{/snippet}
			</PatternCard>
		</li>
	{/each}
</ul>
<a href={resolve('workshop?type=pattern')} target="_blank" class="text-link text-sm">
	Browse all patterns
</a>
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
