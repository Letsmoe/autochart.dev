<!-- @component The levels an account has uploaded, with who can see them and how they are doing. -->
<script lang="ts">
	import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
	import PencilSimpleIcon from 'phosphor-svelte/lib/PencilSimpleIcon';
	import ThumbsDownIcon from 'phosphor-svelte/lib/ThumbsDownIcon';
	import ThumbsUpIcon from 'phosphor-svelte/lib/ThumbsUpIcon';
	import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
	import { resolve } from '$app/paths';
	import DeleteLevelDialog from '#lib/components/site/DeleteLevelDialog.svelte';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';

	let { levels, linkSuffix = '' }: { levels: LevelCard[]; linkSuffix?: string } = $props();

	let toDelete = $state.raw<{ id: string; title: string }>();
	let deletedIds = $state.raw<string[]>([]);
	let shown = $derived(levels.filter(({ id }) => !deletedIds.includes(id)));

	function drop({ id }: { id: string }): void {
		deletedIds = [...deletedIds, id];
	}

	async function allowRemixes(): Promise<void> {
		const response = await fetch('/api/levels/allow-remixes', { method: 'POST' });
		if (!response.ok) {
			showToast('That did not work. Try again.', 'error');
			return;
		}
		showToast('Others may remix your levels now.', 'success');
	}

	const visibilityNames = { draft: 'Draft', unlisted: 'Unlisted', public: 'Public' } as const;

	function countsOf(level: LevelCard) {
		return [
			{ label: 'downloads', value: level.downloadCount, Icon: DownloadSimpleIcon },
			{ label: 'thumbs up', value: level.upCount, Icon: ThumbsUpIcon },
			{ label: 'thumbs down', value: level.downCount, Icon: ThumbsDownIcon }
		];
	}
</script>

<!-- Full loads, since the other pages must not get the editor's isolation headers -->
{#if shown.length > 0}
	<section class="panel" aria-labelledby="published-heading" data-sveltekit-reload>
		<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
			<h2 id="published-heading" class="text-2xl">On the site</h2>
			<Button variant="secondary" size="small" onclick={allowRemixes}>
				Allow remixes of all my levels
			</Button>
		</div>
		<ul class="flex flex-col gap-1">
			{#each shown as level (level.id)}
				<li class="flex flex-wrap items-center rounded-md pr-2 hover:bg-hand-right/15">
					<LevelRow {level} class="min-w-0 flex-1 hover:bg-transparent">
						{@render numbers(level)}
					</LevelRow>
					{@render actions(level)}
					{@render warnings(level)}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<DeleteLevelDialog bind:level={toDelete} ondeleted={drop} />

{#snippet numbers(level: LevelCard)}
	<span class="flex items-center gap-2.5 text-sm sm:gap-4">
		<span
			class={[
				'shrink-0 rounded-full border px-2 text-center text-xs font-semibold sm:w-20',
				level.visibility === 'public'
					? 'border-hand-right text-hand-right'
					: 'border-line text-muted'
			]}
		>
			{visibilityNames[level.visibility]}
		</span>
		{#each countsOf(level) as { label, value, Icon } (label)}
			<span class="flex items-center gap-1 tabular-nums sm:min-w-10 sm:gap-1.5" title={label}>
				<Icon weight="bold" class="size-4 text-muted" aria-hidden="true" />
				{value}<span class="sr-only">{label}</span>
			</span>
		{/each}
	</span>
{/snippet}

{#snippet actions(level: LevelCard)}
	<a
		href="{resolve('/editor')}?level={level.id}{linkSuffix}"
		class="grid size-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"
		title="Edit"
	>
		<PencilSimpleIcon weight="bold" class="size-4" aria-hidden="true" />
		<span class="sr-only">Edit {level.title}</span>
	</a>
	<button
		type="button"
		class="grid size-9 cursor-pointer place-items-center rounded-full text-muted hover:bg-hand-left-strong hover:text-white"
		title="Delete"
		onclick={() => (toDelete = level)}
	>
		<TrashIcon weight="bold" class="size-4" aria-hidden="true" />
		<span class="sr-only">Delete {level.title} from the site</span>
	</button>
{/snippet}

{#snippet warnings(level: LevelCard)}
	{#if level.moderation !== 'visible' || level.takenDown}
		<p class="flex w-full flex-wrap gap-2 pb-2 pl-17 text-xs font-semibold">
			{#if level.moderation !== 'visible'}
				<span class="rounded-full bg-hand-left-strong px-2">{level.moderation} by a moderator</span>
			{/if}
			{#if level.takenDown}
				<span class="rounded-full bg-hand-left-strong px-2">taken down by a copyright notice</span>
			{/if}
		</p>
	{/if}
{/snippet}
