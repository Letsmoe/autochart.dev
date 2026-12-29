<!-- @component Saving the stage, and the saved stages to use: one's own and those others shared. -->
<script lang="ts">
	import PencilSimpleIcon from 'phosphor-svelte/lib/PencilSimpleIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { onMount } from 'svelte';
	import { inviteToJoin } from '#lib/components/site/siteRequest.ts';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import type { StageSummary } from '#lib/shared/stages.ts';
	import StageCard from '#lib/stages/StageCard.svelte';
	import { savedStageOf } from '#lib/stages/stageContent.ts';
	import { StageStore } from '#lib/stages/stageStore.svelte.ts';
	import type { EditorState } from '../editorState.svelte';
	import SaveStageDialog from './SaveStageDialog.svelte';
	import SharedStages from './SharedStages.svelte';
	import StageCardButton from './StageCardButton.svelte';
	import StageDialog from './StageDialog.svelte';
	import UseStageDialog from './UseStageDialog.svelte';

	let { editor }: { editor: EditorState } = $props();

	const store = new StageStore();
	const shelves = [
		{ id: 'own', label: 'Yours' },
		{ id: 'shared', label: 'Shared' }
	];

	let shelf = $state('own');
	let isSaving = $state(false);
	let edited = $state.raw<StageSummary>();
	let used = $state.raw<StageSummary>();

	function startSaving(): void {
		if (!store.signedIn) {
			inviteToJoin('Join to save your stages.');
			return;
		}
		if (savedStageOf(editor.level, editor.difficulty).content.show.elements.length === 0) {
			showToast('Add light elements that are there when the song begins first.', 'info');
			return;
		}
		isSaving = true;
	}

	function use(stage: StageSummary): void {
		used = stage;
	}

	function noteOf({ isPublic, moderation }: StageSummary): string {
		if (moderation !== 'visible') {
			return `${moderation} by a moderator`;
		}
		if (isPublic) {
			return 'Shared';
		}
		return 'Private';
	}

	onMount(() => void store.load());
</script>

<section class="flex flex-col gap-3 border-t border-line pt-4" aria-label="Saved stages">
	<div class="flex items-center justify-between gap-2">
		<h2 class="text-sm font-semibold text-muted">Saved stages</h2>
		<Button size="small" variant="secondary" onclick={startSaving}>Save stage</Button>
	</div>
	<div role="group" aria-label="Shelf" class="grid grid-cols-2 rounded-lg bg-night/60 p-0.5">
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
		<SharedStages onuse={use} />
	{:else}
		<ul class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
			{#each store.stages as stage (stage.id)}
				<li>
					<StageCard {stage} note={noteOf(stage)}>
						{#snippet buttons()}
							<StageCardButton label="Edit {stage.name}" onclick={() => (edited = stage)}>
								<PencilSimpleIcon weight="bold" aria-hidden="true" />
							</StageCardButton>
							<StageCardButton label="Use {stage.name}" onclick={() => (used = stage)}>
								<PlusIcon weight="bold" aria-hidden="true" />
							</StageCardButton>
						{/snippet}
					</StageCard>
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#if isSaving}
	<SaveStageDialog {editor} {store} onclose={() => (isSaving = false)} />
{/if}
{#if edited}
	<StageDialog {store} stage={edited} onclose={() => (edited = undefined)} />
{/if}
{#if used}
	<UseStageDialog {editor} stage={used} onclose={() => (used = undefined)} />
{/if}
