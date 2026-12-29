<!-- @component Whose recorded play the 3D view shows, and how it is going at the moment. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Recording } from '#lib/shared/rankings/recording.ts';
	import PlayerButton from './PlayerButton.svelte';
	import { talliesOf } from './replay';
	import { countUntil } from './timeline';

	interface Props {
		playerName: string;
		/** Missing while it loads. */
		recording: Recording | undefined;
		seconds: number;
		/** Says why there is nothing to watch. */
		message: string;
		onclose: () => void;
		/** What can be done with the play. */
		children?: Snippet;
	}

	let { playerName, recording, seconds, message, onclose, children }: Props = $props();

	let tallies = $derived.by(() => {
		if (recording === undefined) return [];
		return talliesOf(recording.events);
	});
	let tally = $derived(tallies[countUntil(tallies, seconds, (entry) => entry.seconds) - 1]);
</script>

<div
	role="region"
	aria-label="Replay"
	class="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-xl bg-night/70 py-1.5 pr-1.5 pl-4 text-white backdrop-blur-md"
>
	<strong class="menu-text min-w-0 truncate pt-1 pr-1 text-xl">{playerName}</strong>
	{#if message}
		<span class="text-sm">{message}</span>
	{:else if recording === undefined}
		<span class="text-sm text-white/70" role="status">Loading…</span>
	{:else}
		<span class="shrink-0 text-sm tabular-nums">
			{tally?.combo || 0}× <span class="text-white/60">combo</span>
			· {tally?.missCount || 0} <span class="text-white/60">missed</span>
		</span>
	{/if}
	{@render children?.()}
	<PlayerButton icon="close" label="Close the replay" onclick={onclose} />
</div>
