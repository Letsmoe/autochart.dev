<!-- @component The patterns to put into the level: one's own, the site's, and those others shared. -->
<script lang="ts">
	import PencilSimpleIcon from 'phosphor-svelte/lib/PencilSimpleIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { showToast, Toggle } from '#lib/components/ui/index.ts';
	import PatternCard from '#lib/patterns/PatternCard.svelte';
	import { editorPatterns } from '#lib/patterns/patternStore.svelte.ts';
	import { starterPatterns } from '#lib/patterns/starters.ts';
	import { sharedIdOf, type Pattern } from '#lib/shared/patterns.ts';
	import type { EditorState } from '../editorState.svelte';
	import { placePattern, startPatternDrag } from '../patternDrag';
	import PatternDialog from './PatternDialog.svelte';
	import SharedPatterns from './SharedPatterns.svelte';

	let { editor }: { editor: EditorState } = $props();

	const store = editorPatterns();
	const shelves = [
		{ id: 'own', label: 'Yours' },
		{ id: 'starters', label: 'Starters' },
		{ id: 'shared', label: 'By others' }
	];

	let shelf = $state('own');
	let mirrored = $state(false);
	let edited = $state.raw<Pattern>();

	let patterns = $derived.by(() => {
		if (shelf === 'starters') {
			return starterPatterns;
		}
		return store.patterns;
	});

	function chosen(pattern: Pattern) {
		return { content: pattern.content, mirrored, sharedId: sharedIdOf(pattern) };
	}

	function insert(pattern: Pattern): void {
		placePattern(editor, chosen(pattern), editor.cursorBeat);
	}

	async function keep({ name, content }: Pattern): Promise<void> {
		if (await store.save(name, content)) {
			showToast(`“${name}” is one of yours now.`, 'success');
		}
	}

	function noteOf({ tags, isPublic, isAdopted }: Pattern): string {
		const states = [];
		if (isPublic) {
			states.push('shared');
		}
		if (isAdopted) {
			states.push('added');
		}
		return [...states, ...tags].join(' · ');
	}
</script>

<section class="flex flex-col gap-3 border-t border-line pt-4" aria-label="Patterns">
	<div class="flex items-center justify-between gap-2">
		<h2 class="text-sm font-semibold text-muted">Patterns</h2>
		<Toggle label="Mirrored" bind:checked={mirrored} class="px-3! py-1! text-base!" />
	</div>
	<div role="group" aria-label="Shelf" class="grid grid-cols-3 rounded-lg bg-night/60 p-0.5">
		{#each shelves as { id, label } (id)}
			<button
				type="button"
				class="menu-text h-8 cursor-pointer rounded-md pt-0.5 text-lg text-muted hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink"
				aria-pressed={shelf === id}
				onclick={() => (shelf = id)}
			>
				{label}
			</button>
		{/each}
	</div>
	{#if shelf === 'shared'}
		<SharedPatterns {store} />
	{:else}
		{#if patterns.length === 0}
			<p class="text-sm text-muted">Select notes to save them as a pattern.</p>
		{/if}
		<ul class="flex flex-col gap-2">
			{#each patterns as pattern (pattern.id)}
				<li>
					<PatternCard
						name={pattern.name}
						content={pattern.content}
						note={noteOf(pattern)}
						action="Insert"
						draggable="true"
						ondragstart={(event: DragEvent) => startPatternDrag(event, chosen(pattern))}
						onclick={() => insert(pattern)}
					>
						{#snippet buttons()}
							{#if shelf === 'own'}
								<button
									type="button"
									class="glow press grid size-7 cursor-pointer place-items-center rounded-md bg-raised/80"
									aria-label="Edit {pattern.name}"
									title="Edit"
									onclick={() => (edited = pattern)}
								>
									<PencilSimpleIcon weight="bold" aria-hidden="true" />
								</button>
							{:else}
								<button
									type="button"
									class="glow press grid size-7 cursor-pointer place-items-center rounded-md bg-raised/80"
									aria-label="Keep {pattern.name}"
									title="Add to yours"
									onclick={() => void keep(pattern)}
								>
									<PlusIcon weight="bold" aria-hidden="true" />
								</button>
							{/if}
						{/snippet}
					</PatternCard>
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#if edited}
	<PatternDialog {store} pattern={edited} onclose={() => (edited = undefined)} />
{/if}
