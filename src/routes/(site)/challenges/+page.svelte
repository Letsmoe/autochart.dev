<!-- @component Every weekly challenge so far, with its winners. -->
<script lang="ts">
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { phaseText } from '#lib/shared/challenges.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageTitle title="Weekly challenges" />

<div class="fills grid grid-cols-1">
	<ul class="scroll-box grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each data.views as { challenge, entries } (challenge.id)}
			<li class="panel flex flex-col gap-2">
				<h2 class="text-3xl break-words">
					<a href={resolve(`challenges/${challenge.id}`)} class="neon-text no-underline">
						{challenge.title}
					</a>
				</h2>
				<p class="break-words text-muted">{challenge.songName} by {challenge.songAuthorName}</p>
				{#if challenge.phase === 'results'}
					<p class="text-sm text-muted">{formatDate(challenge.votingEndsAt)} UTC</p>
				{:else}
					<p class="menu-text text-xl text-hand-right">{phaseText(challenge, new Date())}</p>
				{/if}
				{#each entries as { level } (level.id)}
					<div class="flex items-center gap-2">
						<TrophyIcon weight="fill" class="size-5 shrink-0 text-warning" aria-label="Winner" />
						<div class="min-w-0 flex-1"><LevelRow {level} byline={level.ownerName} /></div>
					</div>
				{/each}
			</li>
		{:else}
			<li class="panel text-muted">No challenges yet.</li>
		{/each}
	</ul>
</div>
