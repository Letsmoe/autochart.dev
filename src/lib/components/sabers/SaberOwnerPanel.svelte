<!-- @component For the maker of a saber or shape: its details, who sees it, and deleting it. -->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { send } from '#lib/components/site/siteRequest.ts';
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import type { SaberCard } from '#lib/shared/sabers.ts';
	import SaberDetailFields from './SaberDetailFields.svelte';

	let { saber }: { saber: SaberCard } = $props();

	let confirmingDeletion = $state(false);
	let deleting = $state(false);

	const tellWhenSaved: SubmitFunction = () => {
		return async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') showToast('Saved.', 'success');
		};
	};

	async function remove(): Promise<void> {
		deleting = true;
		const response = await send('DELETE', `/api/${saber.kind}s/${saber.id}`);
		deleting = false;
		if (!response) return;
		confirmingDeletion = false;
		showToast(`“${saber.title}” is deleted.`, 'success');
		await goto(resolve(`workshop?type=${saber.kind}`));
	}
</script>

<details class="panel">
	<summary class="cursor-pointer font-semibold">Edit details</summary>
	<form
		method="post"
		action="?/edit"
		class="mt-4 flex flex-col gap-4"
		{@attach enhance(tellWhenSaved)}
	>
		<SaberDetailFields {saber} />
		<div class="flex flex-wrap gap-3">
			<Button type="submit">Save</Button>
			<Button variant="danger" onclick={() => (confirmingDeletion = true)}>
				Delete {saber.kind}
			</Button>
		</div>
	</form>
</details>

<Dialog bind:open={confirmingDeletion} title="Delete this {saber.kind}?">
	<p class="text-muted">
		It is removed for good. Downloaded copies stay.
		{#if saber.kind === 'shape'}Levels that use it lose it.{/if}
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (confirmingDeletion = false)}>Keep it</Button>
		<Button variant="danger" disabled={deleting} onclick={remove}>Delete</Button>
	{/snippet}
</Dialog>
