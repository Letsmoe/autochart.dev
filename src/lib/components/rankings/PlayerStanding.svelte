<!-- @component A player's place in the rankings and how the visitor stands to them, for the profile. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import DiscordButton from '#lib/components/friends/DiscordButton.svelte';
	import type { DiscordAccount, Relation } from '#lib/shared/friends.ts';
	import type { PlayerPlace } from '#lib/shared/rankings/boards.ts';
	import FriendButton from './FriendButton.svelte';
	import { formatGroove } from './numbers';

	interface Props {
		playerId: string;
		playerName: string;
		standing: PlayerPlace | undefined;
		/** Missing on one's own page and without an account. */
		relation: Relation | undefined;
		/** Only of a friend who linked one. */
		discord?: DiscordAccount;
		requestCount: number;
		isOwn: boolean;
	}

	let { playerId, playerName, standing, relation, discord, requestCount, isOwn }: Props = $props();
</script>

{#if standing || relation || isOwn}
	<div class="mb-4 flex flex-col gap-3 border-b border-white/10 pb-4">
		{#if standing}
			<a href={resolve('rankings')} class="menu-text no-underline">
				<span class="block text-lg text-muted">Groove</span>
				<span class="text-4xl tabular-nums">{formatGroove(standing.groove)}</span>
				<span class="text-xl text-muted">· place {standing.place}</span>
			</a>
		{/if}
		{#if relation}
			{#if discord}
				<div><DiscordButton account={discord} name={playerName} /></div>
			{/if}
			<FriendButton {playerId} {playerName} {relation} />
		{/if}
		{#if isOwn}
			<p class="flex flex-wrap items-center gap-x-4 gap-y-1">
				<a href={resolve('progress')} class="text-link">Your progress</a>
				<span class="flex items-center gap-1.5 whitespace-nowrap">
					<a href={resolve('friends')} class="text-link">Your friends</a>
					{#if requestCount > 0}
						<span
							class="menu-text rounded-full bg-hand-left-strong px-2 pt-0.5 text-base text-white tabular-nums"
						>
							{requestCount}<span class="sr-only"> open requests</span>
						</span>
					{/if}
				</span>
			</p>
		{/if}
	</div>
{/if}
