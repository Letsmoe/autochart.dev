<!-- @component The first places of the rankings, for the start page. -->
<script lang="ts">
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import type { PlayerPlace } from '#lib/shared/rankings/boards.ts';
	import { formatGroove } from './numbers';

	interface Props {
		places: PlayerPlace[];
		badges: Map<string, ProfileBadge>;
	}

	let { places, badges }: Props = $props();
</script>

<section class="panel p-4!" aria-labelledby="top-heading">
	<div class="mb-1 flex items-center gap-2">
		<TrophyIcon weight="fill" class="size-6 shrink-0 text-warning" aria-hidden="true" />
		<h2 id="top-heading" class="flex-1 text-2xl">Top players</h2>
		<a href={resolve('rankings')} class="text-link text-sm">All rankings</a>
	</div>
	<ol>
		{#each places as { playerId, playerName, place, groove } (playerId)}
			<li>
				<a
					href={resolve(`users/${playerId}`)}
					class="menu-text flex items-center gap-3 rounded-md px-1 py-1.5 text-xl no-underline hover:bg-hand-right/15"
				>
					<span class={['w-6 text-center text-2xl', place === 1 ? 'text-warning' : 'text-muted']}>
						{place}
					</span>
					<Avatar name={playerName} badge={badges.get(playerId)} class="size-8 text-base" />
					<span class="min-w-0 flex-1 truncate pr-1">{playerName}</span>
					<span class="tabular-nums">
						{formatGroove(groove)}<span class="sr-only"> Groove</span>
					</span>
				</a>
			</li>
		{:else}
			<li class="py-1 text-muted">First place is still free.</li>
		{/each}
	</ol>
</section>
