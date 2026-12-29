<!-- @component Putting a saved stage into the level, instead of what is there or beside it. -->
<script lang="ts">
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import type { StageSummary } from '#lib/shared/stages.ts';
	import { loadStageContent } from '#lib/stages/stageStore.svelte.ts';
	import type { EditorState } from '../editorState.svelte';
	import { withSavedStage, type StageUse } from '../stageUse';

	interface Props {
		editor: EditorState;
		stage: StageSummary;
		onclose: () => void;
	}

	let { editor, stage, onclose }: Props = $props();

	let open = $state(true);
	let isLoading = $state(false);

	function put(level: typeof editor.level): void {
		editor.setLevel(level);
		showToast(`“${stage.name}” is in the level. Undo takes it out again.`, 'success');
		open = false;
	}

	async function use(how: StageUse): Promise<void> {
		isLoading = true;
		const content = await loadStageContent(stage.id);
		isLoading = false;
		if (content === undefined) {
			return;
		}
		try {
			put(withSavedStage(editor.level, { id: stage.id, content }, how));
		} catch (failure) {
			showToast((failure as Error).message, 'error');
		}
	}
</script>

<Dialog bind:open title={stage.name} {onclose}>
	<div class="flex flex-col gap-4">
		<img src={stage.pictureAddress} alt="" width="640" height="360" class="h-auto rounded-lg" />
		<p class="text-sm text-muted">
			Replace takes its stage, colours and elements. Add puts its elements beside yours. Both change
			all difficulties.
		</p>
		<div class="flex justify-end gap-2">
			<Button variant="secondary" size="small" disabled={isLoading} onclick={() => use('add')}>
				Add
			</Button>
			<Button size="small" disabled={isLoading} onclick={() => use('replace')}>Replace</Button>
		</div>
	</div>
</Dialog>
