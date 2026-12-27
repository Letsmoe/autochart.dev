<!-- @component A level's page: preview, numbers, what its mapper wrote and what players say. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { track } from '#lib/analytics/analytics.ts';
	import LevelLeaderboard from '#lib/components/rankings/LevelLeaderboard.svelte';
	import CommentSection from '#lib/components/site/CommentSection.svelte';
	import DifficultyPicker from '#lib/components/site/DifficultyPicker.svelte';
	import LevelHero from '#lib/components/site/LevelHero.svelte';
	import LevelOwnerPanel from '#lib/components/site/LevelOwnerPanel.svelte';
	import LevelPreviewSlot from '#lib/components/site/LevelPreviewSlot.svelte';
	import LevelStats from '#lib/components/site/LevelStats.svelte';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import RatingButtons from '#lib/components/site/RatingButtons.svelte';
	import SongCredits from '#lib/components/site/SongCredits.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { ChartPlace } from '#lib/shared/rankings/boards.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let level = $derived(data.level);
	// The hardest one first; begins again when the visitor goes on to another level
	let difficultyIndex = $derived(level.difficulties.length - 1);
	let difficulty = $derived(level.difficulties[difficultyIndex]);
	// A play belongs to its difficulty, so choosing another one ends it
	let watched = $derived.by<ChartPlace | undefined>(() => {
		void difficulty;
		return undefined;
	});
</script>

{#if level.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this level to “{level.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<LevelHero {level} ownerBadge={data.ownerBadge}>
	<Button
		href="/api/levels/{level.id}/archive?download"
		data-sveltekit-reload
		download
		onclick={() => track('level downloaded')}
	>
		Download
	</Button>
	<RatingButtons
		levelId={level.id}
		upCount={level.upCount}
		downCount={level.downCount}
		ownRating={data.ownRating}
		signedIn={data.user !== undefined}
		isOwner={data.isOwner}
	/>
	<Button href="/editor?level={level.id}" variant="secondary" data-sveltekit-reload>
		Open in editor
	</Button>
	<Button href="/levels/{level.id}/report" variant="ghost">Report</Button>
</LevelHero>

<div
	class="fills mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] fit:mt-4"
>
	<div class="scroll-box flex min-w-0 flex-col gap-6">
		<div class="panel flex flex-col gap-3 p-3!">
			{#key level.id}
				<LevelPreviewSlot
					{level}
					difficulty="{difficulty.characteristic}/{difficulty.name}"
					{watched}
					onunwatch={() => (watched = undefined)}
				/>
			{/key}
			<DifficultyPicker difficulties={level.difficulties} bind:index={difficultyIndex} />
		</div>
		{#if level.description || level.tags.length > 0}
			<section class="panel flex flex-col gap-4" aria-label="About this level">
				{#if level.description}
					<p class="max-w-prose break-words whitespace-pre-line">{level.description}</p>
				{/if}
				{#if level.tags.length > 0}
					<ul class="flex flex-wrap gap-2" aria-label="Tags">
						{#each level.tags as tag (tag)}
							<li>
								<a
									href={resolve(`browse?tags=${encodeURIComponent(tag)}`)}
									class="rounded-full bg-white/8 px-3 py-1 text-sm no-underline transition-colors hover:bg-hand-right/25"
								>
									{tag}
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/if}
		<CommentSection
			levelId={level.id}
			levelOwnerId={level.ownerId}
			newest={data.newestComments}
			user={data.user}
			mayDeleteAll={data.mayDeleteComments}
		/>
	</div>

	<aside class="lean-right scroll-box flex min-w-0 flex-col gap-4 [--eye-height:45%] [--lean:8deg]">
		{#if data.isOwner && level.moderation !== 'removed'}
			<LevelOwnerPanel {level} />
		{/if}
		<LevelStats {level} {difficulty} />
		<LevelLeaderboard
			levelId={level.id}
			{difficulty}
			signedIn={data.user !== undefined}
			onwatch={(place: ChartPlace) => (watched = place)}
		/>
		<SongCredits {level} />
		{#if data.mayModerate}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={level.moderation} action="?/moderate" />
			</section>
		{/if}
	</aside>
</div>
