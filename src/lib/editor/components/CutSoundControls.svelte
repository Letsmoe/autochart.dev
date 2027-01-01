<!-- @component Replaces the editor's cut sounds with the visitor's own files, and brings them back. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { decodedCutSounds } from '#lib/preview/cutSounds.ts';
	import { removeCutSounds, storeCutSounds, storedCutSounds } from '#lib/preview/cutSoundStore.ts';
	import PanelSection from './PanelSection.svelte';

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
		await decodedCutSounds(new OfflineAudioContext(1, 1, 44_100), sounds).catch(() => {
			throw new Error('The browser cannot play one of these files.');
		});
		await storeCutSounds(sounds);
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
				count = stored.length;
			}
		}, show);
	});
</script>

<PanelSection id="cut-sounds" title="Your own cut sounds">
	<div class="flex flex-wrap items-center gap-1 text-sm">
		<Button size="small" variant="secondary" disabled={busy} onclick={() => picker.click()}>
			Choose sounds
		</Button>
		{#if count > 0}
			<Button size="small" variant="ghost" onclick={remove}>Use AutoChart's</Button>
			<span class="text-muted">{count} in use</span>
		{/if}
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
</PanelSection>
