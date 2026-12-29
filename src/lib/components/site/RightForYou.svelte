<!-- @component Levels for the visitor's own skill, or what is missing for them. The page needs the form action `difficulty`. -->
<script lang="ts">
	import ArrowFatLinesUpIcon from 'phosphor-svelte/lib/ArrowFatLinesUpIcon';
	import HeartbeatIcon from 'phosphor-svelte/lib/HeartbeatIcon';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import type { Advice, Suggestion } from '#lib/server/rankings/difficultyAdvice.ts';
	import { difficultyText } from '#lib/shared/rankings/consent.ts';
	import LevelRow from './LevelRow.svelte';

	interface Props {
		advice: Advice;
		nextSteps: Suggestion[];
		comfortable: Suggestion[];
		chosenId: string | undefined;
		onchoose: (event: MouseEvent, id: string) => void;
	}

	let { advice, nextSteps, comfortable, chosenId, onchoose }: Props = $props();

	let groups = $derived(
		[
			{ title: 'Next step', icon: ArrowFatLinesUpIcon, color: 'text-hand-left', list: nextSteps },
			{ title: 'Comfortable', icon: HeartbeatIcon, color: 'text-hand-right', list: comfortable }
		].filter(({ list }) => list.length > 0)
	);

	function playsNeededText(count: number): string {
		if (count === 1) return 'Play 1 more level and your picks show up here.';
		return `Play ${count} more levels and your picks show up here.`;
	}
</script>

{#if advice.state === 'notTakingPart'}
	<div class="panel">
		<p class="mb-3">Picks come from scores your headset sends.</p>
		<a href={resolve('settings/rankings')} class="text-link">Take part in the leaderboards</a>
	</div>
{:else if advice.state === 'off'}
	<div class="panel">
		<p class="mb-3">{difficultyText}</p>
		<form method="post" action="?/difficulty&sort=rightForYou" {@attach enhance()}>
			<input type="hidden" name="allowsDifficultyAdvice" value="yes" />
			<Button type="submit" size="small">Switch on</Button>
		</form>
	</div>
{:else if !advice.isKnown}
	<p class="panel">{playsNeededText(advice.playsNeeded)}</p>
{:else}
	<div class="panel scroll-box flex flex-col gap-1 p-2!">
		<p class="menu-text px-2 pt-2 text-2xl">
			You're at <span class="neon-text text-4xl">{advice.stars.toFixed(1)} stars</span>
		</p>
		{#each groups as group (group.title)}
			<h2 class={['flex items-center gap-2 px-2 pt-2 text-2xl', group.color]}>
				<group.icon weight="fill" class="size-5" aria-hidden="true" />
				{group.title}
			</h2>
			<ul aria-label={group.title} class="flex flex-col gap-1">
				{#each group.list as suggestion (suggestion.level.id)}
					<li>
						<LevelRow
							level={suggestion.level}
							suggested={suggestion}
							chosen={suggestion.level.id === chosenId}
							onclick={(event: MouseEvent) => onchoose(event, suggestion.level.id)}
						/>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="px-2 pb-2 text-muted">Nothing new at your level. Try fewer filters.</p>
		{/each}
	</div>
{/if}
