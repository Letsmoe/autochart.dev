<!-- @component A window with pictures of all sabers, to choose one or none. -->
<script lang="ts">
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import type { SaberColors } from '#lib/preview/saberStudio.ts';
	import { SaberCatalogue } from '#lib/sabers/saberCatalogue.svelte.ts';
	import type { SaberCard } from '#lib/shared/sabers.ts';
	import SaberTile from './SaberTile.svelte';

	interface Props {
		open: boolean;
		chosen: SaberChoice | undefined;
		colors: SaberColors;
		onchoose: (saber: SaberChoice | undefined, title: string) => void;
		/** What the button for choosing none says. */
		noneLabel?: string;
	}

	interface Entry extends SaberChoice {
		title: string;
		note: string;
	}

	let {
		open = $bindable(false),
		chosen,
		colors,
		onchoose,
		noneLabel = 'No recommendation'
	}: Props = $props();

	const catalogue = new SaberCatalogue();
	const visibilityNotes = { draft: 'Draft, only for you', unlisted: 'Unlisted', public: 'Public' };

	let groups = $derived(
		[
			{ name: 'Yours', sabers: catalogue.mine.map(entryOfMine) },
			{
				name: 'By AutoChart',
				sabers: catalogue.designs.map(({ id, title }): Entry => ({
					source: 'own',
					id,
					title,
					note: 'by AutoChart'
				}))
			},
			{ name: 'By players', sabers: catalogue.others.map(entryOfOther) }
		].filter(({ sabers }) => sabers.length > 0)
	);

	$effect(() => {
		if (open) void catalogue.start();
	});

	function entryOfMine({ id, title, visibility }: SaberCard): Entry {
		return { source: 'published', id, title, note: visibilityNotes[visibility] };
	}

	function entryOfOther({ id, title, ownerName }: SaberCard): Entry {
		return { source: 'published', id, title, note: `by ${ownerName}` };
	}

	function choose(saber: SaberChoice | undefined, title: string): void {
		onchoose(saber, title);
		open = false;
	}

	/** Gets the next page once the end of the list comes near. */
	function loadsMore(end: HTMLElement) {
		const sight = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) void catalogue.more();
			},
			{ rootMargin: '300px' }
		);
		sight.observe(end);
		return () => sight.disconnect();
	}
</script>

<Dialog bind:open title="Choose a saber" class="w-[min(58rem,calc(100vw-2rem))]">
	{#if open}
		<div class="flex gap-2">
			<input
				type="search"
				class="control"
				placeholder="Name of a saber"
				aria-label="Search sabers"
				value={catalogue.text}
				oninput={(event) => catalogue.search(event.currentTarget.value)}
			/>
			<Button
				variant="secondary"
				size="small"
				class="shrink-0 whitespace-nowrap"
				onclick={() => choose(undefined, '')}
			>
				{noneLabel}
			</Button>
		</div>
		<div class="mt-3 flex h-[min(34rem,65vh)] flex-col gap-5 overflow-y-auto pr-1">
			{#each groups as { name, sabers } (name)}
				<section aria-label={name}>
					<h3 class="mb-2 text-xl">{name}</h3>
					<ul class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
						{#each sabers as saber (saber.id)}
							<li>
								<SaberTile
									{saber}
									{colors}
									title={saber.title}
									note={saber.note}
									chosen={saber.source === chosen?.source && saber.id === chosen.id}
									onchoose={() => choose({ source: saber.source, id: saber.id }, saber.title)}
								/>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
			{#if catalogue.failed}
				<p class="text-sm text-muted" role="alert">
					The sabers of players could not be loaded.
					<button
						type="button"
						class="text-link cursor-pointer"
						onclick={() => void catalogue.start()}
					>
						Try again
					</button>
				</p>
			{:else if catalogue.loading}
				<p class="text-sm text-muted" role="status">Loading…</p>
			{:else if catalogue.isEmpty}
				<p class="text-muted">No saber by that name.</p>
			{:else if catalogue.hasMore}
				<div class="h-px shrink-0" {@attach loadsMore}></div>
			{/if}
		</div>
	{/if}
</Dialog>
