<!-- @component The square picture of a playlist: four covers of its levels, else the first or a drawn one. -->
<script lang="ts">
	import type { PlaylistCard } from '#lib/shared/playlists.ts';
	import CoverArt from './CoverArt.svelte';

	interface Props {
		playlist: Pick<PlaylistCard, 'id' | 'covers'>;
		class?: string;
	}

	let { playlist, class: extraClass }: Props = $props();

	let pictures = $derived.by(() => {
		if (playlist.covers.length === 4) return playlist.covers;
		if (playlist.covers.length > 0) return playlist.covers.slice(0, 1);
		return [{ id: playlist.id, coverAddress: '' }];
	});
</script>

<div
	class={['grid aspect-square overflow-hidden', pictures.length === 4 && 'grid-cols-2', extraClass]}
>
	{#each pictures as picture (picture.id)}
		<CoverArt level={picture} class="size-full" />
	{/each}
</div>
