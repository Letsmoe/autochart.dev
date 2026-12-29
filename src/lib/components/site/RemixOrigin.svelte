<!-- @component Which level a remix was made from. -->
<script lang="ts">
	import { resolve } from '$app/paths';

	interface Props {
		/** Absent once the original is not public anymore. */
		original?: { id: string; title: string; ownerName: string };
	}

	let { original }: Props = $props();
</script>

<p class="panel break-words">
	{#if original}
		Remix of <a href={resolve(`levels/${original.id}`)} class="text-link">{original.title}</a>
		by {original.ownerName}
	{:else}
		Remix of a level that is no longer available
	{/if}
</p>
