<!-- @component The current weekly challenge as a strip on the start page, with the one thing to do in its phase. -->
<script lang="ts">
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import { phaseText, type ChallengeView } from '#lib/shared/challenges.ts';

	let { view }: { view: ChallengeView } = $props();

	let challenge = $derived(view.challenge);
	let winners = $derived(view.entries.filter(({ winner }) => winner));
	let heading = $derived.by(() => {
		if (challenge.phase !== 'results') return phaseText(challenge, new Date());
		if (winners.length > 1) return 'Winners';
		return 'Winner';
	});
</script>

<section
	class="panel flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-4! py-2.5!"
	aria-labelledby="challenge-heading"
>
	<TrophyIcon weight="fill" class="size-7 shrink-0 text-warning" aria-hidden="true" />
	<div class="menu-text min-w-0 flex-1">
		<p class="truncate pr-1 text-base leading-tight text-hand-right">
			Weekly challenge · {heading}
		</p>
		<h2 id="challenge-heading" class="truncate pr-1 text-2xl leading-tight">
			<a href={resolve(`challenges/${challenge.id}`)} class="no-underline">{challenge.title}</a>
		</h2>
	</div>
	{#if challenge.phase === 'mapping'}
		<!-- A full load, since the editor needs headers of its own -->
		<Button size="small" href="/editor?challenge={challenge.id}" data-sveltekit-reload>
			Map this song
		</Button>
	{:else if challenge.phase === 'voting'}
		<Button size="small" href="/challenges/{challenge.id}">Vote</Button>
	{:else}
		<p class="min-w-0 text-right text-sm">
			{#each winners as { level } (level.id)}
				<a href={resolve(`levels/${level.id}`)} class="block truncate font-semibold no-underline">
					{level.title}
				</a>
				<span class="block truncate text-muted">by {level.ownerName}</span>
			{/each}
		</p>
	{/if}
</section>
