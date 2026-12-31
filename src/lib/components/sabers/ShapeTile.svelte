<!-- @component A shape in a list: its picture and its name, as a link to its page. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import ShapePicture from './ShapePicture.svelte';

	interface Props {
		id: string;
		title: string;
		/** A second line, such as who made it. */
		note: string;
	}

	let { id, title, note }: Props = $props();
</script>

<a
	href={resolve(`shapes/${id}`)}
	class="flex w-full min-w-0 flex-col overflow-hidden rounded-lg text-left no-underline hover:bg-hand-right/15"
>
	<ShapePicture {id} />
	<span class="menu-text w-full min-w-0 px-2.5 pt-2 pb-1">
		<span class="block truncate text-xl">{title}</span>
		<span class="block truncate text-base text-muted">{note}</span>
	</span>
</a>
