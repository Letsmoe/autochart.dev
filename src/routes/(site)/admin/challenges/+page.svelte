<!-- @component The weekly challenges, planned and past, and a form to plan the next one. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import SongRightsFields from '#lib/components/site/SongRightsFields.svelte';
	import { Button, Dialog, Field } from '#lib/components/ui/index.ts';
	import { challengeTitleLength, type ChallengeSummary } from '#lib/shared/challenges.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let toDelete = $state.raw<ChallengeSummary>();

	const phaseNames = {
		upcoming: 'Planned',
		mapping: 'Mapping',
		voting: 'Voting',
		results: 'Ended'
	};
</script>

<PageTitle title="Challenges" back="/admin" />

<div class="fills grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
	<ul class="scroll-box flex flex-col gap-3">
		{#each data.challenges as challenge (challenge.id)}
			<li class="panel flex flex-wrap items-center gap-4">
				<div class="min-w-0 flex-1">
					<p class="menu-text text-2xl break-words">
						{#if challenge.phase === 'upcoming'}
							{challenge.title}
						{:else}
							<a href={resolve(`challenges/${challenge.id}`)} class="text-link">
								{challenge.title}
							</a>
						{/if}
					</p>
					<p class="text-sm break-words text-muted">
						{challenge.songName} by {challenge.songAuthorName}
					</p>
					<p class="text-sm text-muted tabular-nums">
						{formatDate(challenge.mappingStartsAt)} · {formatDate(challenge.mappingEndsAt)} ·
						{formatDate(challenge.votingEndsAt)} UTC
					</p>
				</div>
				<span class="text-sm font-semibold">{phaseNames[challenge.phase]}</span>
				<Button variant="danger" size="small" onclick={() => (toDelete = challenge)}>Delete</Button>
			</li>
		{:else}
			<li class="panel text-muted">No challenges yet.</li>
		{/each}
	</ul>

	<section class="panel scroll-box" aria-labelledby="new-heading">
		<h2 id="new-heading" class="mb-3 text-2xl">New challenge</h2>
		<form
			method="post"
			action="?/create"
			enctype="multipart/form-data"
			class="flex flex-col gap-4"
			{@attach enhance()}
		>
			<Field label="Title" name="title" required maxlength={challengeTitleLength} />
			<Field label="Song file" name="song" type="file" accept="audio/*,.egg" required />
			<Field label="Artist" name="songAuthorName" required maxlength={100} />
			<Field label="Song name" name="songName" required maxlength={100} />
			<SongRightsFields />
			<Field label="Mapping starts (UTC)" name="mappingStartsAt" type="datetime-local" required />
			<Field label="Mapping ends (UTC)" name="mappingEndsAt" type="datetime-local" required />
			<Field label="Voting ends (UTC)" name="votingEndsAt" type="datetime-local" required />
			<Button type="submit">Create</Button>
		</form>
	</section>
</div>

<Dialog
	bind:open={() => toDelete !== undefined, () => (toDelete = undefined)}
	title="Delete this challenge?"
>
	<p class="text-muted">“{toDelete?.title}”, its entries and votes are removed for good.</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (toDelete = undefined)}>Keep it</Button>
		<form
			method="post"
			action="?/remove"
			{@attach enhance(() => async ({ update }) => {
				toDelete = undefined;
				await update();
			})}
		>
			<input type="hidden" name="targetId" value={toDelete?.id} />
			<Button type="submit" variant="danger">Delete</Button>
		</form>
	{/snippet}
</Dialog>
