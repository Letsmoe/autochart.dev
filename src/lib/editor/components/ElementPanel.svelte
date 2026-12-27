<!-- @component The light elements of the difficulty as a tree. What can be done with them is at them in the 3D view. -->
<script lang="ts">
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import DiamondIcon from 'phosphor-svelte/lib/DiamondIcon';
	import WarningIcon from 'phosphor-svelte/lib/WarningIcon';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Button } from '#lib/components/ui/index.ts';
	import { copyCount, isBuiltIn, isGroup, type Thing } from '#lib/elements/model.ts';
	import type { BasicShows } from '../basicShows.svelte';
	import type { EditorState } from '../editorState.svelte';
	import { elementRows, groupsAroundAll } from '../elementRows';
	import BasicShowPanel from './BasicShowPanel.svelte';
	import ElementIcon from './ElementIcon.svelte';
	import Kbd from './Kbd.svelte';

	interface Props {
		editor: EditorState;
		/** Absent where the site does not offer them. */
		shows: BasicShows | undefined;
		/** Opens the pictures of what can be added. */
		onadd: () => void;
		onlearn: () => void;
	}

	let { editor, shows, onadd, onlearn }: Props = $props();

	const mostRows = 300;
	const openIds = new SvelteSet<string>();

	let { elements } = $derived(editor);
	let rows = $derived(elementRows(elements.show, openIds, mostRows));
	let sharing = $derived(elements.sharedWith.map(({ name }) => name).join(', '));

	$effect(() => elements.watchLane(elements.show));

	/** What is chosen in the 3D view shall be seen here too. */
	$effect(() => {
		const { selectedIds } = elements;
		untrack(() => groupsAroundAll(elements.show, selectedIds).forEach((id) => openIds.add(id)));
	});

	$effect(() => () => (elements.hoveredId = undefined));

	function toggle(id: string): void {
		if (!openIds.delete(id)) {
			openIds.add(id);
		}
	}

	function iconKind(thing: Thing) {
		if (isGroup(thing) || !isBuiltIn(thing.kind)) {
			return undefined;
		}
		return thing.kind;
	}

	/** Empty for a single one. */
	function copiesText(thing: Thing): string {
		if (isGroup(thing) || copyCount(thing) < 2) {
			return '';
		}
		return `×${copyCount(thing)}`;
	}
</script>

<div class="flex flex-col gap-3">
	{#if shows}
		<BasicShowPanel {editor} {shows} />
	{/if}
	{#if elements.sharedWith.length > 0}
		<label class="flex items-start gap-2 rounded-lg border border-line px-3 py-2.5 text-sm">
			<input type="checkbox" class="mt-0.5" bind:checked={elements.editsAllSharing} />
			<span>
				Also change it in {sharing}
				<span class="block text-muted">
					They have the same show. Otherwise your next change gives this difficulty its own.
				</span>
			</span>
		</label>
	{/if}
	{#if rows.length === 0}
		<p class="text-sm text-muted">
			Build a light show from small pieces and ready shapes, and let them move with the song.
		</p>
		<Button onclick={onadd}>Add an element <Kbd action="elementAdd" /></Button>
	{:else}
		<ul aria-label="Light elements" class="flex flex-col">
			{#each rows as { thing, depth, isOpen }, index (`${index} ${thing.id}`)}
				{const kind = $derived(iconKind(thing))}
				<li
					class={['tree-row', { chosen: elements.selectedIds.includes(thing.id) }]}
					style:--depth={depth}
					onpointerenter={() => (elements.hoveredId = thing.id)}
					onpointerleave={() => (elements.hoveredId = undefined)}
				>
					{#if isOpen !== undefined}
						<button
							type="button"
							class="grid w-6 shrink-0 cursor-pointer place-items-center self-stretch text-muted hover:text-ink"
							aria-label="Contents of the group"
							aria-expanded={isOpen}
							onclick={() => toggle(thing.id)}
						>
							{#if isOpen}
								<CaretDownIcon weight="bold" class="size-3.5" aria-hidden="true" />
							{:else}
								<CaretRightIcon weight="bold" class="size-3.5" aria-hidden="true" />
							{/if}
						</button>
					{/if}
					<button
						type="button"
						class={[
							'flex min-w-0 grow cursor-pointer items-center gap-2 py-1 pr-2 text-left text-sm',
							isOpen === undefined && 'pl-2'
						]}
						aria-pressed={elements.selectedIds.includes(thing.id)}
						onclick={(event) => elements.select(thing.id, event.shiftKey || event.ctrlKey)}
					>
						{#if kind}
							<span class="w-6 shrink-0"><ElementIcon {kind} /></span>
						{/if}
						<span class="truncate">{elements.nameOf(thing)}</span>
						<span class="text-muted tabular-nums">{copiesText(thing)}</span>
						<span class="ml-auto flex items-center gap-2">
							{#if elements.hidingIds.includes(thing.id)}
								<WarningIcon
									weight="bold"
									class="size-4 text-warning"
									aria-label="In the way of notes"
								/>
							{/if}
							{#if thing.cues?.length}
								<span class="flex items-center gap-0.5 text-xs text-muted" title="Cues">
									<DiamondIcon weight="fill" class="size-3" aria-hidden="true" />
									{thing.cues.length}
								</span>
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
		{#if rows.length === mostRows}
			<p class="text-sm text-muted">The list ends here. Choose the others in the 3D view.</p>
		{/if}
		<p class="text-sm text-muted">
			Hold Shift to choose several. Group them to move and light them as one.
		</p>
	{/if}
	<Button size="small" variant="ghost" onclick={onlearn}>How do elements work?</Button>
</div>

<style>
	.tree-row {
		position: relative;
		display: flex;
		align-items: center;
		margin-left: calc(var(--depth) * 1.25rem);
		border-radius: 0.375rem;
	}

	/* A line down from the group it is in */
	.tree-row::before {
		content: '';
		position: absolute;
		inset-block: 0;
		left: -0.5rem;
		width: 1px;
		background-color: var(--color-line);
	}

	.tree-row:hover {
		background-color: rgb(255 255 255 / 0.06);
	}

	.tree-row.chosen {
		background-color: color-mix(in srgb, var(--color-hand-right) 22%, transparent);
		box-shadow: inset 0 0 0 1px var(--color-hand-right);
	}
</style>
