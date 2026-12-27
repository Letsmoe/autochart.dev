<!-- @component The songs an account keeps for its headsets, with a tile that uploads more. -->
<script lang="ts">
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { invalidateAll } from '$app/navigation';
	import { ProgressBar, showToast } from '#lib/components/ui/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { headsetLimits, headsetSongsPath, type HeadsetSong } from '#lib/shared/headsets.ts';
	import { send, sendFile } from './siteRequest.ts';

	let { songs }: { songs: HeadsetSong[] } = $props();

	let picker = $state.raw<HTMLInputElement>();
	let uploading = $state.raw<{ name: string; done: number; count: number }>();
	let removing = $state('');

	let usedMegabytes = $derived(songs.reduce((sum, song) => sum + song.bytes, 0) / 1_000_000);

	async function upload(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const files = [...(input.files || [])];
		let added = 0;
		for (const [done, file] of files.entries()) {
			uploading = { name: file.name, done, count: files.length };
			const path = `${headsetSongsPath}?name=${encodeURIComponent(file.name)}`;
			if (await sendFile('POST', path, file)) added += 1;
		}
		uploading = undefined;
		input.value = '';
		await invalidateAll();
		if (added > 0) showToast('Your headset gets it the next time you play.', 'success');
	}

	async function remove(song: HeadsetSong): Promise<void> {
		removing = song.id;
		if (await send('DELETE', `${headsetSongsPath}/${song.id}`)) await invalidateAll();
		removing = '';
	}
</script>

<div class="flex flex-col gap-4">
	<input
		bind:this={picker}
		type="file"
		multiple
		class="hidden"
		accept=".mp3,.ogg,.egg,.flac,.wav,.m4a"
		aria-label="Song files"
		onchange={upload}
	/>
	{#if uploading}
		<section class="panel" aria-label="Uploading">
			<ProgressBar label={uploading.name} fraction={(uploading.done + 0.5) / uploading.count} />
		</section>
	{:else}
		<MenuTile
			label="Add songs"
			hint="MP3, OGG, FLAC, WAV or M4A"
			color="red"
			icon={PlusIcon}
			onclick={() => picker?.click()}
		/>
	{/if}
	<p class="panel text-sm text-muted">
		Only you and your headsets get these songs back. Your headset turns them into levels by itself.
	</p>
</div>

<section class="lean-right panel flex min-w-0 flex-col" aria-labelledby="songs-heading">
	<h2 id="songs-heading" class="text-2xl">Songs</h2>
	<p class="mb-3 text-sm text-muted tabular-nums">
		{Math.round(usedMegabytes)} of {headsetLimits.totalBytes / 1_000_000} MB used
	</p>
	<ul class="scroll-box flex flex-col gap-1">
		{#each songs as song (song.id)}
			<li class="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
				<span class="min-w-0 flex-1 truncate" title={song.name}>{song.name}</span>
				<span class="text-sm text-muted tabular-nums">
					{(song.bytes / 1_000_000).toFixed(1)} MB
				</span>
				<button
					type="button"
					class="cursor-pointer text-sm text-muted hover:text-hand-left"
					disabled={removing === song.id}
					aria-label="Remove {song.name}"
					onclick={() => remove(song)}
				>
					Remove
				</button>
			</li>
		{:else}
			<li class="text-muted">Nothing here yet.</li>
		{/each}
	</ul>
</section>
