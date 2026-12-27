<!-- @component The first three players on columns of light in the colours of their profiles. -->
<script lang="ts">
	import CrownIcon from 'phosphor-svelte/lib/CrownIcon';
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import TargetIcon from 'phosphor-svelte/lib/TargetIcon';
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { PlayerPlace } from '#lib/shared/rankings/boards.ts';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import CountryFlag from './CountryFlag.svelte';
	import { formatGroove, formatPercent } from './numbers';
	import PlaceChange from './PlaceChange.svelte';

	interface Props {
		places: PlayerPlace[];
		badges: Map<string, ProfileBadge>;
	}

	let { places, badges }: Props = $props();

	/** By place, for players without a colour of their own. */
	const usualColors = ['#ffc93c', '#1fb0ff', '#ff2d8e'];

	function colorOf(player: PlayerPlace, index: number): string {
		return badges.get(player.playerId)?.color || usualColors[index];
	}
</script>

<ol class="podium" aria-label="Podium">
	{#each places as player, index (player.playerId)}
		<li class="step step-{index + 1}" style:--light={colorOf(player, index)}>
			<a
				href={resolve(`users/${player.playerId}`)}
				class="flex w-full min-w-0 flex-col items-center no-underline"
			>
				{#if index === 0}
					<CrownIcon weight="fill" class="crown size-8" aria-hidden="true" />
				{/if}
				<span class="picture">
					<Avatar
						name={player.playerName}
						badge={badges.get(player.playerId)}
						class={index === 0 ? 'size-20 text-4xl sm:size-24' : 'size-14 text-2xl sm:size-18'}
					/>
				</span>
				<span class="mt-2 flex max-w-full items-center gap-2 px-1">
					{#if player.country}<CountryFlag country={player.country} />{/if}
					<span
						class={[
							'menu-text truncate pt-1 pr-1 leading-tight',
							index === 0 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
						]}
					>
						{player.playerName}
					</span>
				</span>
			</a>
			<div class="column">
				<span class="flex items-center gap-1.5">
					<span class="menu-text text-5xl sm:text-6xl">{player.place}</span>
					<PlaceChange change={player.placeChange} />
				</span>
				<span class="menu-text pr-1 text-2xl tabular-nums">{formatGroove(player.groove)}</span>
				<ul class="flex flex-wrap justify-center gap-x-3 text-sm tabular-nums">
					<li title="Accuracy">
						<TargetIcon weight="bold" class="inline size-3.5" aria-hidden="true" />
						<span class="sr-only">Accuracy</span>
						{formatPercent(player.averageAccuracy)}
					</li>
					<li title="Plays">
						<PlayIcon weight="fill" class="inline size-3.5" aria-hidden="true" />
						<span class="sr-only">Plays</span>
						{player.playCount.toLocaleString('en')}
					</li>
					<li title="Ranked plays">
						<TrophyIcon weight="fill" class="inline size-3.5" aria-hidden="true" />
						<span class="sr-only">Ranked plays</span>
						{player.countingPlays.toLocaleString('en')}
					</li>
				</ul>
			</div>
		</li>
	{/each}
</ol>

<style>
	.podium {
		display: grid;
		flex-shrink: 0;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: end;
		gap: 0.75rem;
	}

	.step {
		display: flex;
		min-width: 0;
		flex-direction: column;
		align-items: center;
		gap: 0.6rem;
	}

	/* The best one stands in the middle, but is read first */
	.step-1 {
		grid-area: 1 / 2;
	}

	.step-2 {
		grid-area: 1 / 1;
	}

	.step-3 {
		grid-area: 1 / 3;
	}

	.picture {
		display: grid;
		border-radius: 24%;
		box-shadow:
			0 0 0 2px var(--light),
			0 0 28px -4px var(--light);
		transition: transform 200ms var(--spring);
	}

	a:hover .picture {
		transform: translateY(-4px) scale(1.04);
	}

	.step :global(.crown) {
		margin-bottom: 0.2rem;
		color: var(--light);
		filter: drop-shadow(0 0 8px var(--light));
	}

	.column {
		display: flex;
		width: 100%;
		flex-direction: column;
		align-items: center;
		border-top: 3px solid color-mix(in srgb, var(--light), white 45%);
		border-radius: 0.5rem 0.5rem 0 0;
		background: linear-gradient(
			color-mix(in srgb, var(--light) 60%, rgb(4 8 20 / 0.8)),
			color-mix(in srgb, var(--light) 8%, rgb(4 8 20 / 0.6))
		);
		box-shadow: 0 -8px 30px -8px var(--light);
		padding-top: 0.6rem;
		transform-origin: bottom;
		animation: rise 700ms var(--spring) backwards;
	}

	.step-1 .column {
		height: 11rem;
		animation-delay: 240ms;
	}

	.step-2 .column {
		height: 9.75rem;
		animation-delay: 120ms;
	}

	.step-3 .column {
		height: 9rem;
	}

	@keyframes rise {
		from {
			transform: scaleY(0);
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.column {
			animation: none;
		}
	}
</style>
