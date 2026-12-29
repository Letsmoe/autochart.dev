<!-- @component A playlist in a grid of them. It links to the playlist's page. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { visibilityLabels, type PlaylistCard } from '#lib/shared/playlists.ts';
	import PlaylistCovers from './PlaylistCovers.svelte';

	interface Props {
		playlist: PlaylistCard;
		/** Instead of who made it, for one's own. */
		showsVisibility?: boolean;
	}

	let { playlist, showsVisibility = false }: Props = $props();

	let detail = $derived.by(() => {
		if (showsVisibility) return visibilityLabels[playlist.visibility];
		return playlist.ownerName;
	});
	let count = $derived.by(() => {
		if (playlist.levelCount === 1) return '1 level';
		return `${playlist.levelCount} levels`;
	});
</script>

<a
	href={resolve(`playlists/${playlist.id}`)}
	class="panel group flex h-full flex-col gap-2 p-2! no-underline transition hover:-translate-y-1 hover:bg-hand-right/15"
>
	<PlaylistCovers
		{playlist}
		class="rounded-md shadow-[0_14px_30px_-14px_rgb(31_208_255/0.6)] transition group-hover:shadow-[0_18px_40px_-12px_rgb(255_45_142/0.7)]"
	/>
	<span class="menu-text min-w-0">
		<span class="block truncate pt-1 pr-1.5 text-2xl">{playlist.title}</span>
		<span class="flex justify-between gap-2 text-lg text-muted">
			<span class="truncate pr-1">{detail}</span>
			<span class="shrink-0 tabular-nums">{count}</span>
		</span>
	</span>
</a>
