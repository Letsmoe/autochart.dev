<!-- @component Saving the stage of the difficulty that is being edited. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { Button, Dialog, Field, showToast, Toggle } from '#lib/components/ui/index.ts';
	import { stageLimits } from '#lib/shared/stages.ts';
	import { savedStageOf } from '#lib/stages/stageContent.ts';
	import type { StageStore } from '#lib/stages/stageStore.svelte.ts';
	import type { EditorState } from '../editorState.svelte';

	interface Props {
		editor: EditorState;
		store: StageStore;
		onclose: () => void;
	}

	let { editor, store, onclose }: Props = $props();

	const saved = untrack(() => savedStageOf(editor.level, editor.difficulty));

	let open = $state(true);
	let name = $state('');
	let isPublic = $state(false);
	let isSaving = $state(false);

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (isSaving || !name.trim()) {
			return;
		}
		isSaving = true;
		const stage = { name: name.trim(), isPublic, content: saved.content };
		if (await store.save(stage)) {
			showToast(`“${stage.name}” is saved.`, 'success');
			open = false;
		}
		isSaving = false;
	}
</script>

<Dialog bind:open title="Save stage" {onclose}>
	<form class="flex flex-col gap-4" onsubmit={save}>
		<Field label="Name" bind:value={name} maxlength={stageLimits.nameLength} required />
		{#if saved.leftOut > 0}
			<p class="text-sm text-muted">
				Movements tied to this song stay out ({saved.leftOut}).
			</p>
		{/if}
		<Toggle label="Share with everyone" bind:checked={isPublic} />
		<p class="text-sm text-muted">Others may use a shared stage in their levels.</p>
		<div class="flex justify-end">
			<Button type="submit" size="small" disabled={isSaving}>Save</Button>
		</div>
	</form>
</Dialog>
