<!-- @component What can be done with the selected notes or light events, shown right at them. -->
<script lang="ts">
	import CopyIcon from 'phosphor-svelte/lib/CopyIcon';
	import FlipHorizontalIcon from 'phosphor-svelte/lib/FlipHorizontalIcon';
	import FlipVerticalIcon from 'phosphor-svelte/lib/FlipVerticalIcon';
	import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
	import { ProgressBar, showToast } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { Rewriting } from '../rewriting.svelte';
	import BarButton from './bar/BarButton.svelte';
	import BarDivider from './bar/BarDivider.svelte';
	import FloatingBar from './bar/FloatingBar.svelte';
	import LaneActions from './LaneActions.svelte';
	import LightActions from './LightActions.svelte';
	import NoteActions from './NoteActions.svelte';
	import OwnColor from './OwnColor.svelte';
	import PropertyFields from './PropertyFields.svelte';
	import SavePattern from './SavePattern.svelte';

	interface Props {
		editor: EditorState;
		/** Missing where nothing is generated. */
		rewriting?: Rewriting;
		/** The middle of the selection, in pixels from the left of the timeline. */
		x: number;
		/** The timeline's. */
		width: number;
	}

	let { editor, rewriting, x, width }: Props = $props();

	/** A single object has no part around it that could be written anew. */
	let isPart = $derived(editor.selection.size > 1);
	let editsNotes = $derived(editor.mode === 'notes');

	function copySelection(): void {
		editor.copySelection();
		showToast(`${editor.selection.size} copied. Paste puts them under the pointer.`);
	}
</script>

<FloatingBar label="Actions for the selection" tourTarget="selection-menu" {x} {width}>
	{#if rewriting?.progress}
		<div class="flex min-w-72 items-center gap-3 px-2 py-1" role="status">
			<div class="grow pb-1">
				<ProgressBar label={rewriting.progress.stage} fraction={rewriting.progress.fraction} />
			</div>
			<BarButton label="Stop" onclick={() => rewriting.cancel()} />
		</div>
	{:else}
		{#if isPart && rewriting}
			<BarButton
				label="Regenerate"
				action="regenerate"
				tone="cyan"
				title="Rewrites this part in the style around it"
				onclick={() => void rewriting.regenerateSelection()}
			/>
		{/if}
		{#if editsNotes && rewriting}
			<BarButton
				label="Continue from here"
				action="continue"
				tone="pink"
				title="Rewrites everything after the selection in your style"
				onclick={() => void rewriting.continueNotes()}
			/>
		{/if}
		{#if rewriting && (isPart || editsNotes)}
			<BarDivider />
		{/if}
		{#if editsNotes}
			<NoteActions {editor} />
			<OwnColor {editor} />
			{#if editor.lane.isOffered}
				<LaneActions {editor} />
			{/if}
		{:else}
			<LightActions {editor} />
		{/if}
		<PropertyFields {editor} />
		<BarButton
			label="Mirror"
			icon={FlipHorizontalIcon}
			action="mirror"
			onclick={() => editor.mirrorSelection()}
		/>
		{#if editsNotes}
			<BarButton
				label="Swap top and bottom"
				icon={FlipVerticalIcon}
				action="flip"
				onclick={() => editor.flipSelection()}
			/>
		{/if}
		<BarButton label="Copy" icon={CopyIcon} action="copy" onclick={copySelection} />
		{#if editsNotes && rewriting}
			<SavePattern {editor} />
		{/if}
		<BarButton
			label="Delete"
			icon={TrashIcon}
			action="delete"
			onclick={() => editor.deleteSelection()}
		/>
	{/if}
</FloatingBar>
