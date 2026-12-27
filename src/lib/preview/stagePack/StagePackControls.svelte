<!-- @component Loads stages made from the visitor's own copy of the game, and removes them again. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { importStagePack, installStagePacks, removeStagePacks } from './index';

	let count = $state(0);
	let busy = $state(false);
	let picker: HTMLInputElement;

	function show(failure: unknown): void {
		showToast((failure as Error).message, 'error');
	}

	async function load(): Promise<void> {
		const file = picker.files?.[0];
		picker.value = '';
		if (file === undefined) {
			return;
		}
		busy = true;
		try {
			count = (await importStagePack(file)).length;
			showToast('Your stages are ready. They stay in this browser.', 'success');
		} catch (failure) {
			show(failure);
		}
		busy = false;
	}

	async function remove(): Promise<void> {
		try {
			await removeStagePacks();
			count = 0;
		} catch (failure) {
			show(failure);
		}
	}

	onMount(() => {
		installStagePacks().then((names) => (count = names.length), show);
	});
</script>

<details class="text-sm">
	<summary class="cursor-pointer text-muted">Stages from your own copy of the game</summary>
	<div class="mt-2 flex flex-col gap-2">
		<p class="text-muted">
			A stage pack is made on your computer with the converter in the site's source code (<code>
				tools/stage-pack
			</code>). It is never uploaded.
			{#if count > 0}
				In use: {count} of your stages.
			{/if}
		</p>
		<div class="flex flex-wrap gap-1">
			<Button size="small" variant="secondary" disabled={busy} onclick={() => picker.click()}>
				Load a stage pack
			</Button>
			{#if count > 0}
				<Button size="small" variant="ghost" onclick={remove}>Remove them</Button>
			{/if}
		</div>
		<input
			bind:this={picker}
			class="hidden"
			type="file"
			accept=".zip"
			aria-label="Stage pack file"
			onchange={load}
		/>
	</div>
</details>
