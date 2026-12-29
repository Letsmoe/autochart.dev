<!-- @component A link that dares to beat one play: the score, the level and the way to the headset. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import FriendButton from '#lib/components/rankings/FriendButton.svelte';
	import { formatPercent } from '#lib/components/rankings/numbers.ts';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import LevelPreviewSlot from '#lib/components/site/LevelPreviewSlot.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { modAddress } from '#lib/shared/modAddress.ts';
	import { scoreLinkConsentText, scoreLinkPath } from '#lib/shared/rankings/scoreLinks.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let dare = $derived(data.dare);
	let level = $derived(data.level);
	let visitor = $derived(data.visitor);
	let score = $derived(dare.score.toLocaleString('en'));
	let cardTitle = $derived(`Beat ${dare.playerName}: ${score} on ${level.title}`);
	let cardText = $derived(
		`${dare.difficulty}, ${formatPercent(dare.accuracy)}. Race the ghost on your headset.`
	);
	let signInAddress = $derived(`/sign-in?next=${encodeURIComponent(scoreLinkPath(dare.code))}`);
</script>

<svelte:head>
	<title>{cardTitle} · AutoChart</title>
	<meta name="description" content={cardText} />
	<meta name="robots" content="noindex" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="AutoChart" />
	<meta property="og:title" content={cardTitle} />
	<meta property="og:description" content={cardText} />
	<meta property="og:url" content="{data.origin}{scoreLinkPath(dare.code)}" />
	{#if level.coverAddress}
		<meta property="og:image" content="{data.origin}{level.coverAddress}" />
	{/if}
	<meta name="twitter:card" content="summary" />
</svelte:head>

{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<header class="panel mb-5 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 px-6! py-4!">
	<Avatar name={dare.playerName} badge={data.badge} class="size-20 text-4xl" />
	<div class="min-w-0 flex-1 basis-64">
		<h1 class="pr-2 text-4xl break-words sm:text-5xl">Beat {dare.playerName}</h1>
		<p class="menu-text text-2xl text-white/80">
			<a href={resolve(`levels/${level.id}`)} class="text-link">{level.title}</a>
			· {dare.difficulty}
		</p>
	</div>
	<p class="menu-text tabular-nums sm:text-right">
		<span class="sr-only">Score to beat</span>
		<span class="block text-6xl text-hand-right">{score}</span>
		<span class="block text-2xl text-muted">{formatPercent(dare.accuracy)}</span>
	</p>
</header>

<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:40%] [--lean:8deg] lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="panel p-3! max-lg:order-2">
		<LevelPreviewSlot {level} difficulty="{dare.characteristic}/{dare.difficulty}" />
	</div>

	<aside class="lean-right scroll-box flex min-w-0 flex-col gap-4">
		<section class="panel flex flex-col gap-3" aria-labelledby="play-heading">
			<h2 id="play-heading" class="text-2xl">Your turn</h2>
			{#if visitor.hasHeadset}
				<form method="post" action="?/send" class="flex flex-col" {@attach enhance()}>
					<Button type="submit">Send to my headset</Button>
				</form>
				{#if form && 'sent' in form}
					<Notice kind="success">Sent. Open AutoChart on your headset.</Notice>
				{/if}
			{:else}
				<Button href={modAddress} rel="external">Get the mod</Button>
				{#if data.user}
					<Button href="/headset" variant="secondary">Link your headset</Button>
				{:else}
					<Button href={signInAddress} variant="secondary">Sign in to send it over</Button>
				{/if}
			{/if}
		</section>

		<section class="panel" aria-labelledby="beaten-heading">
			<h2 id="beaten-heading" class="mb-2 text-2xl">Beaten by</h2>
			{#if data.beaters.length === 0}
				<p class="text-sm text-muted">Nobody yet.</p>
			{:else}
				<ol>
					{#each data.beaters as beater (beater.playerId)}
						<li
							class="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 odd:bg-white/4"
						>
							<a href={resolve(`users/${beater.playerId}`)} class="min-w-0 truncate no-underline">
								{beater.playerName}
							</a>
							<span class="menu-text text-xl tabular-nums">
								{beater.score.toLocaleString('en')}
							</span>
						</li>
					{/each}
				</ol>
			{/if}
		</section>

		{#if visitor.relation}
			<section class="panel" aria-label="Friendship">
				<FriendButton
					playerId={dare.playerId}
					playerName={dare.playerName}
					relation={visitor.relation}
				/>
			</section>
		{/if}

		{#if visitor.isOwner}
			<section class="panel flex flex-col gap-3" aria-labelledby="own-heading">
				<h2 id="own-heading" class="text-2xl">Your link</h2>
				<p class="text-sm text-muted">{scoreLinkConsentText}</p>
				<form method="post" action="?/switchOff" class="flex" {@attach enhance()}>
					<Button type="submit" variant="danger" size="small">Switch off</Button>
				</form>
			</section>
		{/if}
	</aside>
</div>
