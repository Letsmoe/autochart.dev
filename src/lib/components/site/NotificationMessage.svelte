<!-- @component A message of the site or its moderators in the list of notifications. A long one opens on a click. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { MessageNotification } from '#lib/shared/following.ts';
	import { formatAge } from './formatting';

	interface Props {
		entry: MessageNotification;
		onopen: () => void;
	}

	let { entry, onopen }: Props = $props();

	const shortLength = 220;

	let isLong = $derived(entry.text.length > shortLength);
	let isOpen = $state(false);

	function toggle(): void {
		isOpen = !isOpen;
		if (isOpen) onopen();
	}
</script>

<div class="min-w-0 flex-1 text-sm break-words">
	<p>
		<strong>{entry.title || 'AutoChart team'}</strong>
		<span class="text-muted">· {formatAge(entry.date)}</span>
	</p>
	<p class={['mt-0.5 whitespace-pre-line', isLong && !isOpen && 'line-clamp-3']}>{entry.text}</p>
	<p class="mt-1 flex flex-wrap gap-x-4">
		{#if isLong}
			<button
				type="button"
				class="text-link cursor-pointer"
				aria-expanded={isOpen}
				onclick={toggle}
			>
				{#if isOpen}Show less{:else}Read all{/if}
			</button>
		{/if}
		{#if entry.link}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the server made the path -->
			<a href={entry.link.path} class="text-link" onclick={onopen}>{entry.link.label}</a>
		{/if}
		{#each entry.levels as level (level.id)}
			<a href={resolve(`levels/${level.id}`)} class="text-link" onclick={onopen}>{level.title}</a>
		{/each}
	</p>
</div>
