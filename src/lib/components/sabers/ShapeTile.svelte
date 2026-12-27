<!-- @component A shape in a list: its picture and its name, as a link to its page. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { shapePictures } from '#lib/preview/saberPictures.ts';
	import { loadPublishedShape } from '#lib/sabers/library.ts';
	import { colorPairs } from './saberColors.svelte.ts';

	interface Props {
		id: string;
		title: string;
		/** A second line, such as who made it. */
		note: string;
	}

	let { id, title, note }: Props = $props();

	function picture(shapeId: string) {
		return shapePictures.inSight(() => loadPublishedShape(shapeId), colorPairs[0]);
	}
</script>

<a
	href={resolve(`shapes/${id}`)}
	class="flex w-full min-w-0 flex-col overflow-hidden rounded-lg text-left no-underline hover:bg-hand-right/15"
>
	<canvas
		class="aspect-[18/11] w-full bg-night"
		width="360"
		height="220"
		aria-hidden="true"
		{@attach picture(id)}
	></canvas>
	<span class="menu-text w-full min-w-0 px-2.5 pt-2 pb-1">
		<span class="block truncate text-xl">{title}</span>
		<span class="block truncate text-base text-muted">{note}</span>
	</span>
</a>
