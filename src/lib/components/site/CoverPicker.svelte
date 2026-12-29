<!-- @component The cover of the level that is being published, with a button to choose another one. -->
<script lang="ts">
	import ImageIcon from 'phosphor-svelte/lib/ImageIcon';
	import { showToast } from '#lib/components/ui/index.ts';
	import { withCover } from '#lib/editor/media.ts';
	import type { Level } from '#lib/level/index.ts';
	import CoverArt from './CoverArt.svelte';

	let { level = $bindable() }: { level: Level } = $props();

	let address = $state('');
	let cover = $derived(level.files.get(level.info.coverFileName));

	$effect(() => {
		if (cover === undefined) {
			address = '';
			return;
		}
		const next = URL.createObjectURL(new Blob([cover as BlobPart]));
		address = next;
		return () => URL.revokeObjectURL(next);
	});

	async function choose(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const picture = input.files?.[0];
		if (picture === undefined) return;
		try {
			level = await withCover(level, picture);
		} catch {
			showToast('This picture could not be read.', 'error');
		}
		input.value = '';
	}
</script>

<label class="picker glow press">
	<CoverArt level={{ id: level.info.songName, coverAddress: address }} class="size-28 rounded-lg" />
	<span class="menu-text flex items-center gap-2 text-2xl">
		<ImageIcon weight="bold" class="size-6" aria-hidden="true" />
		{cover ? 'Change cover' : 'Add a cover'}
	</span>
	<input type="file" class="sr-only" accept="image/*" aria-label="Cover" onchange={choose} />
</label>

<style>
	.picker {
		display: flex;
		align-items: center;
		gap: 1.1rem;
		cursor: pointer;
		border-radius: 0.75rem;
		background-color: rgb(255 255 255 / 0.05);
		padding: 0.5rem;
	}

	.picker:hover {
		background-color: rgb(31 208 255 / 0.14);
	}

	.picker:has(:focus-visible) {
		outline: 2px solid var(--color-hand-right);
		outline-offset: 2px;
	}
</style>
