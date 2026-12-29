<!-- @component A weekly challenge: its song, its times, the entries and the voting. -->
<script lang="ts">
	import TrophyIcon from 'phosphor-svelte/lib/TrophyIcon';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import SongCredits from '#lib/components/site/SongCredits.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { phaseText, type ChallengeEntry } from '#lib/shared/challenges.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let challenge = $derived(data.challenge);
	let isVoting = $derived(challenge.phase === 'voting');

	function voteText({ votes }: ChallengeEntry): string {
		if (votes === 1) return '1 vote';
		return `${votes} votes`;
	}

	function mayVoteFor({ level }: ChallengeEntry): boolean {
		return isVoting && data.mayVote && level.ownerId !== data.viewerId;
	}
</script>

<PageTitle title={challenge.title} back="/challenges" />

{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<div class="fills grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
	<section class="panel scroll-box" aria-labelledby="entries-heading">
		<h2 id="entries-heading" class="mb-3 text-2xl">Entries</h2>
		<ul class="flex flex-col gap-2">
			{#each data.entries as entry (entry.level.id)}
				<li class="flex flex-wrap items-center gap-3">
					<div class="min-w-48 flex-1">
						<LevelRow level={entry.level} byline={entry.level.ownerName} />
					</div>
					{#if entry.winner}
						<TrophyIcon weight="fill" class="size-6 text-warning" aria-label="Winner" />
					{/if}
					{#if entry.votes !== undefined}
						<span class="menu-text w-20 text-right text-xl tabular-nums">{voteText(entry)}</span>
					{/if}
					{#if mayVoteFor(entry)}
						<form method="post" action="?/vote" {@attach enhance()}>
							<input type="hidden" name="levelId" value={entry.level.id} />
							{#if data.ownVote === entry.level.id}
								<Button variant="secondary" size="small" disabled>Your vote</Button>
							{:else}
								<Button type="submit" variant="secondary" size="small">Vote</Button>
							{/if}
						</form>
					{/if}
				</li>
			{:else}
				<li class="text-muted">No entries yet.</li>
			{/each}
		</ul>
	</section>

	<aside class="scroll-box flex min-w-0 flex-col gap-4">
		<section class="panel flex flex-col gap-3" aria-label="Times">
			<p class="menu-text text-3xl text-hand-right">{phaseText(challenge, new Date())}</p>
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt class="text-muted">Mapping until</dt>
				<dd>{formatDate(challenge.mappingEndsAt)} UTC</dd>
				<dt class="text-muted">Voting until</dt>
				<dd>{formatDate(challenge.votingEndsAt)} UTC</dd>
			</dl>
			{#if challenge.phase === 'mapping'}
				<!-- A full load, since the editor needs headers of its own -->
				<Button href="/editor?challenge={challenge.id}" data-sveltekit-reload>Map this song</Button>
			{/if}
			{#if isVoting && data.viewerId === ''}
				<Button
					href="{resolve('sign-in')}?next={encodeURIComponent(`/challenges/${challenge.id}`)}"
				>
					Sign in to vote
				</Button>
			{/if}
		</section>
		<SongCredits level={challenge} />
	</aside>
</div>
