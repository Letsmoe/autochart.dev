<!-- @component Players with their numbers, in front of bars as long as their share of the leader's groove. -->
<script lang="ts">
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import TargetIcon from 'phosphor-svelte/lib/TargetIcon';
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import { defaultProfileColor } from '#lib/shared/profileColors.ts';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import type { PlayerPlace } from '#lib/shared/rankings/boards.ts';
	import CountryFlag from './CountryFlag.svelte';
	import { formatGroove, formatPercent } from './numbers';
	import PlaceChange from './PlaceChange.svelte';

	interface Props {
		players: PlayerPlace[];
		badges: Map<string, ProfileBadge>;
		ownId: string | undefined;
		mostGroove: number;
	}

	let { players, badges, ownId, mostGroove }: Props = $props();
</script>

<table class="panel w-full table-fixed border-separate border-spacing-y-1 px-2! py-2!">
	<caption class="sr-only">Players</caption>
	<thead class="text-sm text-muted">
		<tr>
			<th scope="col" class="w-14 sm:w-20"><span class="sr-only">Place</span></th>
			<th scope="col"><span class="sr-only">Player</span></th>
			<th scope="col" class="w-20 sm:w-24">Groove</th>
			<th scope="col" class="w-20 max-sm:hidden">
				<PlayIcon weight="fill" class="mr-1 inline size-3.5" aria-hidden="true" />Plays
			</th>
			<th scope="col" class="w-24 max-sm:hidden">
				<TrophyIcon weight="fill" class="mr-1 inline size-3.5" aria-hidden="true" />Ranked
			</th>
			<th scope="col" class="w-24 max-sm:hidden">
				<TargetIcon weight="bold" class="mr-1 inline size-3.5" aria-hidden="true" />Accuracy
			</th>
		</tr>
	</thead>
	<tbody>
		{#each players as player (player.playerId)}
			<tr
				class={[player.playerId === ownId && 'own']}
				style:--light={badges.get(player.playerId)?.color || defaultProfileColor}
				style:--share="{(player.groove / mostGroove) * 100}%"
			>
				<td class="pl-3 whitespace-nowrap">
					<span class="menu-text text-2xl text-muted tabular-nums">{player.place}</span>
					<PlaceChange change={player.placeChange} />
				</td>
				<td>
					<a
						href={resolve(`users/${player.playerId}`)}
						class="flex min-w-0 items-center gap-2.5 py-1.5 no-underline"
					>
						<Avatar
							name={player.playerName}
							badge={badges.get(player.playerId)}
							class="size-10 text-xl"
						/>
						{#if player.country}<CountryFlag country={player.country} />{/if}
						<strong class="menu-text truncate pt-0.5 pr-1 text-2xl leading-tight">
							{player.playerName}
						</strong>
					</a>
				</td>
				<td class="menu-text number text-2xl">{formatGroove(player.groove)}</td>
				<td class="number max-sm:hidden">{player.playCount.toLocaleString('en')}</td>
				<td class="number max-sm:hidden">{player.countingPlays.toLocaleString('en')}</td>
				<td class="number max-sm:hidden">{formatPercent(player.averageAccuracy)}</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	th {
		padding-right: 0.75rem;
		text-align: right;
		font-weight: 600;
		white-space: nowrap;
	}

	.number {
		padding-right: 0.75rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	tbody tr {
		border-radius: 0.6rem;
		background: linear-gradient(
				90deg,
				color-mix(in srgb, var(--light) 6%, transparent),
				color-mix(in srgb, var(--light) 34%, transparent)
			)
			0 0 / var(--share) 100% no-repeat;
		transition: background-color 160ms;
	}

	tbody tr:hover {
		background-color: rgb(255 255 255 / 0.07);
	}

	.own {
		box-shadow: inset 0 0 0 2px var(--color-hand-right);
	}
</style>
