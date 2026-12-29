<!-- @component A level's page: preview, numbers, what its mapper wrote and what players say. -->
<script lang="ts">
	import PencilSimpleIcon from 'phosphor-svelte/lib/PencilSimpleIcon';
	import { onMount, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { track } from '#lib/analytics/analytics.ts';
	import ChallengeEntryPanel from '#lib/components/challenges/ChallengeEntryPanel.svelte';
	import LevelLeaderboard from '#lib/components/rankings/LevelLeaderboard.svelte';
	import AddToPlaylist from '#lib/components/site/AddToPlaylist.svelte';
	import CommentSection from '#lib/components/site/CommentSection.svelte';
	import DifficultyPicker from '#lib/components/site/DifficultyPicker.svelte';
	import FitSign from '#lib/components/site/FitSign.svelte';
	import FollowButton from '#lib/components/site/FollowButton.svelte';
	import LevelHero from '#lib/components/site/LevelHero.svelte';
	import LevelLinkCard from '#lib/components/site/LevelLinkCard.svelte';
	import LevelOwnerPanel from '#lib/components/site/LevelOwnerPanel.svelte';
	import LevelPreviewSlot from '#lib/components/site/LevelPreviewSlot.svelte';
	import LevelStats from '#lib/components/site/LevelStats.svelte';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import MoreActions from '#lib/components/site/MoreActions.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import RatingButtons from '#lib/components/site/RatingButtons.svelte';
	import RemixButton from '#lib/components/site/RemixButton.svelte';
	import RemixList from '#lib/components/site/RemixList.svelte';
	import RemixOrigin from '#lib/components/site/RemixOrigin.svelte';
	import ShareLevel from '#lib/components/site/ShareLevel.svelte';
	import SongCredits from '#lib/components/site/SongCredits.svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import type { ChartPlace } from '#lib/shared/rankings/boards.ts';
	import { difficultyKey } from '#lib/shared/rankings/ownDifficulty.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let level = $derived(data.level);
	// The hardest one first; begins again when the visitor goes on to another level
	let difficultyIndex = $derived(level.difficulties.length - 1);
	let difficulty = $derived(level.difficulties[difficultyIndex]);
	let fit = $derived(data.fits[difficultyKey(difficulty)]);
	let isListable = $derived(
		level.visibility !== 'draft' && level.moderation === 'visible' && !level.takenDown
	);
	// A play belongs to its difficulty, so choosing another one ends it
	let watched = $derived.by<ChartPlace | undefined>(() => {
		void difficulty;
		return undefined;
	});
	let wantsClip = $state(false);
	let canEncode = $state(false);
	let onclip = $derived.by(() => {
		if (!canEncode || !data.clip) return undefined;
		return (place: ChartPlace) => watch({ ...place }, true);
	});

	function watch(place: ChartPlace, forClip: boolean): void {
		wantsClip = forClip;
		watched = place;
	}

	/** Of a play of any difficulty. The page has to be on that one before, since changing it ends a play. */
	async function makeClip(place: ChartPlace, index: number): Promise<void> {
		difficultyIndex = index;
		await tick();
		watch({ ...place }, true);
	}

	async function findOutAboutClips(): Promise<void> {
		const { clipFormat } = await import('#lib/clips/encoding.ts');
		canEncode = (await clipFormat()) !== undefined;
	}

	onMount(() => {
		if (!data.clip) return;
		findOutAboutClips().catch((failure: unknown) =>
			console.warn('This browser cannot make clips', failure)
		);
	});

	async function removeCredit(): Promise<void> {
		const response = await fetch(`/api/levels/${level.id}/credit`, { method: 'DELETE' });
		if (!response.ok) {
			showToast('This did not work. Try it again.', 'error');
			return;
		}
		await invalidateAll();
	}
</script>

{#if data.sharing}
	<LevelLinkCard
		title={level.title}
		mapperName={level.ownerName}
		pageUrl={data.sharing.pageUrl}
		coverUrl={data.sharing.coverUrl}
		oEmbedUrl={data.sharing.oEmbedUrl}
	/>
{/if}
{#if level.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this level to “{level.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

{#snippet followOwner()}
	{#if !data.isOwner}
		<span class="mx-1 inline-block align-middle">
			<FollowButton
				mapperId={level.ownerId}
				mapperName={level.ownerName}
				isFollowed={data.ownerFollow.isFollowed}
				signedIn={data.user !== undefined}
			/>
		</span>
	{/if}
{/snippet}

<LevelHero
	{level}
	ownerBadge={data.ownerBadge}
	mappers={data.mappers}
	beside={followOwner}
	stageMakers={data.stageMakers}
>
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
	{#if data.isOwner}
		<Button href="/editor?level={level.id}" class="max-sm:*:px-3" data-sveltekit-reload>
			<PencilSimpleIcon weight="bold" class="size-6" aria-hidden="true" />
			Edit
		</Button>
	{:else}
		<Button
			href="/editor?level={level.id}"
			variant="secondary"
			class="max-sm:*:px-3"
			data-sveltekit-reload
		>
			Open in editor
		</Button>
	{/if}
	{#if data.sharing}
		<ShareLevel
			levelId={level.id}
			difficulties={level.difficulties}
			chosenIndex={difficultyIndex}
			pageUrl={data.sharing.pageUrl}
			embedCode={data.sharing.embedCode}
			onclip={onclip && makeClip}
		/>
	{/if}
	{#if data.mayRemix}
		<RemixButton levelId={level.id} signedIn={data.user !== undefined} />
	{/if}
	{#key level.id}
		<MoreActions>
			{#if isListable}
				<AddToPlaylist levelId={level.id} />
			{/if}
			<Button href="/levels/{level.id}/report" variant="ghost">Report</Button>
			{#if data.mappers.some(({ id }) => id === data.user?.id)}
				<Button variant="ghost" onclick={removeCredit}>Remove my name</Button>
			{/if}
		</MoreActions>
	{/key}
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
					clip={data.clip}
					opensClip={wantsClip}
					onunwatch={() => (watched = undefined)}
				/>
			{/key}
			<div class="flex flex-wrap items-center gap-3">
				<div class="grow">
					<DifficultyPicker difficulties={level.difficulties} bind:index={difficultyIndex} />
				</div>
				{#if fit}<FitSign {fit} />{/if}
			</div>
		</div>
		{#if data.remix.isRemix}
			<RemixOrigin original={data.remix.original} />
		{/if}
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
		{#if data.challengeEntry}
			<ChallengeEntryPanel choice={data.challengeEntry} />
		{/if}
		<LevelStats {level} {difficulty} />
		<LevelLeaderboard
			levelId={level.id}
			{difficulty}
			signedIn={data.user !== undefined}
			onwatch={(place: ChartPlace) => watch(place, false)}
			{onclip}
		/>
		<SongCredits {level} />
		{#if data.remix.remixes.length > 0}
			<RemixList remixes={data.remix.remixes} />
		{/if}
		{#if data.mayModerate}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={level.moderation} action="?/moderate" />
			</section>
		{/if}
	</aside>
</div>
