<!-- @component What a friend played last, each next to one's own best, as links to the levels. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatPercent } from '#lib/components/rankings/numbers.ts';
	import type { FriendScore } from '#lib/shared/friends.ts';

	let { name, plays }: { name: string; plays: FriendScore[] } = $props();

	function comparison({ ownAccuracy, beatsYou }: FriendScore): string {
		if (ownAccuracy === undefined) return 'You have not played it';
		if (beatsYou) return `Beats your ${formatPercent(ownAccuracy)}`;
		return `You lead with ${formatPercent(ownAccuracy)}`;
	}
</script>

<ul class="w-full" aria-label="Last played by {name}">
	{#each plays as play (`${play.levelId} ${play.difficulty}`)}
		<li>
			<a
				href={resolve(`levels/${play.levelId}`)}
				class="flex items-center gap-3 rounded-lg px-1 py-1.5 no-underline hover:bg-hand-right/15"
			>
				{#if play.coverAddress}
					<img
						src={play.coverAddress}
						alt=""
						class="size-9 rounded-md object-cover"
						loading="lazy"
					/>
				{:else}
					<span class="size-9 rounded-md bg-raised"></span>
				{/if}
				<span class="min-w-0 flex-1 text-sm">
					<span class="block truncate">{play.title}</span>
					<span class={['block truncate', play.beatsYou ? 'text-hand-left' : 'text-muted']}>
						{comparison(play)}
					</span>
				</span>
				<span class="menu-text text-xl tabular-nums">{formatPercent(play.accuracy)}</span>
			</a>
		</li>
	{/each}
</ul>
