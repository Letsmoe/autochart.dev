<!-- @component Replaces the editor's cut sounds with the visitor's own files, and brings them back. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { decodedCutSounds } from '../cutSounds';
	import { removeCutSounds, storeCutSounds, storedCutSounds } from './index';

	const maxFiles = 20;
	const maxFileBytes = 2 * 1024 * 1024;

	let count = $state(0);
	let busy = $state(false);
	let picker: HTMLInputElement;

	function show(failure: unknown): void {
		showToast((failure as Error).message, 'error');
	}

	async function use(files: File[]): Promise<void> {
		if (files.length > maxFiles || files.some((file) => file.size > maxFileBytes)) {
			throw new Error('Choose at most 20 sounds of up to 2 MB each.');
		}
		const sounds = await Promise.all(
			files.map(async (file) => new Uint8Array(await file.arrayBuffer()))
		);
		const cutSounds = { short: sounds, long: sounds };
		await decodedCutSounds(new OfflineAudioContext(1, 1, 44_100), cutSounds).catch(() => {
			throw new Error('The browser cannot play one of these files.');
		});
		await storeCutSounds(cutSounds);
		count = sounds.length;
		showToast('Your cut sounds play from the next time you press Play.', 'success');
	}

	async function load(): Promise<void> {
		const files = [...(picker.files || [])];
		picker.value = '';
		if (files.length === 0) {
			return;
		}
		busy = true;
		await use(files).catch(show);
		busy = false;
	}

	async function remove(): Promise<void> {
		await removeCutSounds().then(() => (count = 0), show);
	}

	onMount(() => {
		storedCutSounds().then((stored) => {
			if (stored !== undefined) {
				count = stored.long.length;
			}
		}, show);
	});
</script>

<details class="text-sm">
	<summary class="cursor-pointer text-muted">Your own cut sounds</summary>
	<div class="mt-2 flex flex-col gap-2">
		<p class="text-muted">
			Choose one or more sound files. They stay in this browser and are never uploaded.
			{#if count > 0}
				In use: {count}.
			{/if}
		</p>
		<div class="flex flex-wrap gap-1">
			<Button size="small" variant="secondary" disabled={busy} onclick={() => picker.click()}>
				Choose sounds
			</Button>
			{#if count > 0}
				<Button size="small" variant="ghost" onclick={remove}>Use AutoChart's</Button>
			{/if}
		</div>
		<input
			bind:this={picker}
			class="hidden"
			type="file"
			accept="audio/*"
			multiple
			aria-label="Cut sound files"
			onchange={load}
		/>
	</div>
</details>
