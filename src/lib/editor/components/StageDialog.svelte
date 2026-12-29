<!-- @component Renaming, sharing and deleting one of one's own stages. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Dialog, Field, showToast, Toggle } from '#lib/components/ui/index.ts';
	import { stageLimits, type StageSummary } from '#lib/shared/stages.ts';
	import type { StageStore } from '#lib/stages/stageStore.svelte.ts';

	interface Props {
		store: StageStore;
		stage: StageSummary;
		onclose: () => void;
	}

	let { store, stage, onclose }: Props = $props();

	let open = $state(true);
	let name = $state(untrack(() => stage.name));
	let isPublic = $state(untrack(() => stage.isPublic));

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (await store.change(stage, name, isPublic)) {
			showToast('Stage saved.', 'success');
			open = false;
		}
	}

	async function remove(): Promise<void> {
		if (await store.remove(stage)) {
			open = false;
		}
	}
</script>

<Dialog bind:open title="Your stage" {onclose}>
	<form class="flex flex-col gap-4" onsubmit={save}>
		<img src={stage.pictureAddress} alt="" width="640" height="360" class="h-auto rounded-lg" />
		<Field label="Name" bind:value={name} maxlength={stageLimits.nameLength} required />
		<Toggle label="Share with everyone" bind:checked={isPublic} />
		<p class="text-sm text-muted">Others may use a shared stage in their levels.</p>
		<a href={resolve(`stages/${stage.id}`)} target="_blank" class="text-link text-sm">Its page</a>
		<div class="flex justify-between gap-2">
			<Button variant="danger" size="small" onclick={remove}>Delete</Button>
			<Button type="submit" size="small">Save</Button>
		</div>
	</form>
</Dialog>
