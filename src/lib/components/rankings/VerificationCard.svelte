<!-- @component An entry of the verification queue. Where there is room it fits the window without scrolling. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import CoverArt from '#lib/components/site/CoverArt.svelte';
	import {
		difficultyLabel,
		formatAge,
		formatDate,
		formatDuration
	} from '#lib/components/site/formatting.ts';
	import LevelPreviewSlot from '#lib/components/site/LevelPreviewSlot.svelte';
	import { grooveOf } from '#lib/shared/rankings/groove.ts';
	import { playVerdict } from '#lib/shared/rankings/playScales.ts';
	import { verificationReasons } from '#lib/shared/rankings/rankingRules.ts';
	import type {
		VerificationChart,
		VerificationEntry,
		VerificationPlay
	} from '#lib/shared/rankings/verification.ts';
	import { formatGroove, formatPercent } from './numbers';
	import PlayScales from './PlayScales.svelte';
	import ReviewDecision from './ReviewDecision.svelte';
	import ReviewedPlayer from './ReviewedPlayer.svelte';
	import SimilarPlayNotice from './SimilarPlayNotice.svelte';
	import VerdictTag from './VerdictTag.svelte';

	interface Props {
		entry: VerificationEntry;
		/** Stays when the page goes on to the next entry, so its play starts by itself. */
		isWatching: boolean;
		/** The address of a form action that keeps the filter of the list. */
		actionAddress: (name: string) => string;
	}

	let { entry, isWatching = $bindable(), actionAddress }: Props = $props();

	const verdicts = {
		normal: { tone: 'good', text: 'Nothing unusual' },
		look: { tone: 'look', text: 'Worth a look' },
		suspicious: { tone: 'bad', text: 'Suspicious' }
	} as const;

	let subject = $derived.by(() => {
		if (entry.kind === 'chart') return entry.chart;
		return entry.play;
	});
	let level = $derived({ id: subject.levelId, coverAddress: subject.coverAddress });
	let addressee = $derived.by(() => {
		if (entry.kind === 'chart') return entry.chart.authorName;
		return entry.play.playerName;
	});
	let verdict = $derived.by(() => {
		if (entry.kind === 'chart') return undefined;
		return verdicts[playVerdict(entry.play.flags)];
	});
	let numbers = $derived.by(() => {
		if (entry.kind === 'chart') return chartNumbers(entry.chart);
		return playNumbers(entry.play);
	});

	let isReplayClosed = $state(false);
	let isGhostShown = $state(true);
	let watched = $derived.by(() => {
		if (entry.kind === 'chart' || !entry.play.hasRecording || !isWatching) return undefined;
		const { id, playerName, score, accuracy } = entry.play;
		return { playId: id, playerName, score, accuracy, recordingAddress: recordingAddress(id) };
	});
	let ghost = $derived.by(() => {
		if (entry.kind === 'chart' || !isGhostShown || !entry.play.similar?.hasRecording) {
			return undefined;
		}
		const { playId, alignment } = entry.play.similar;
		return { recordingAddress: recordingAddress(playId), alignment };
	});

	function recordingAddress(playId: string): string {
		return resolve(`admin/verification/recordings/${playId}`);
	}

	function chartNumbers(chart: VerificationChart): [string, string][] {
		return [
			['Stars', chart.stars.toFixed(2)],
			['Notes a second', (chart.noteCount / Math.max(1, chart.playedSeconds)).toFixed(1)],
			['Notes', chart.noteCount.toLocaleString('en')],
			['Length', formatDuration(Math.round(chart.playedSeconds))],
			['Players', String(chart.playerCount)],
			['Version', String(chart.versionNumber)]
		];
	}

	function playNumbers(play: VerificationPlay): [string, string][] {
		return [
			['Accuracy', formatPercent(play.accuracy)],
			['Misses', String(play.missCount)],
			['Score', play.score.toLocaleString('en')],
			['Stars', play.stars.toFixed(2)],
			['Groove', formatGroove(grooveOf(play.stars, play.accuracy))]
		];
	}

	function watch(): void {
		isWatching = true;
		isReplayClosed = false;
	}

	function closeReplay(): void {
		isWatching = false;
		isReplayClosed = true;
	}
</script>

{#snippet head()}
	<header class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-line p-3">
		<CoverArt {level} class="size-12 shrink-0 rounded-md" />
		<div class="min-w-48 flex-1">
			<h2 class="truncate text-2xl">
				{#if entry.kind === 'play'}
					<a href={resolve(`users/${entry.play.playerId}`)}>{entry.play.playerName}</a> on
				{/if}
				<a href={resolve(`levels/${subject.levelId}`)}>{subject.title}</a>
				{#if entry.kind === 'chart'}by {addressee}{/if}
			</h2>
			<p class="text-sm text-muted">
				{difficultyLabel(subject.difficulty)}
				{#if subject.characteristic !== 'Standard'}· {subject.characteristic}{/if}
				· {entry.reasons.map((reason) => verificationReasons[reason]).join(', ')}
				· {formatAge(entry.createdAt)}
			</p>
		</div>
		<dl class="flex flex-wrap gap-x-5 gap-y-1">
			{#each numbers as [label, value] (label)}
				<div>
					<dt class="text-xs text-muted">{label}</dt>
					<dd class="menu-text text-xl tabular-nums">{value}</dd>
				</div>
			{/each}
		</dl>
		{#if verdict}
			<VerdictTag {...verdict} />
		{/if}
	</header>
{/snippet}

{#snippet reports(texts: string[])}
	{#each texts as text, index (index)}
		<blockquote
			class="shrink-0 rounded-md border-l-4 border-warning bg-warning/10 px-3 py-1.5 text-sm break-words"
		>
			<span class="text-muted">Reported:</span>
			{text}
		</blockquote>
	{/each}
{/snippet}

{#snippet bestPlays(chart: VerificationChart)}
	<section>
		<h3 class="mb-2 text-xl">Best so far</h3>
		<ol class="flex flex-col gap-1 text-sm">
			{#each chart.best as { playerName, accuracy }, index (index)}
				<li class="flex justify-between gap-3 rounded-md bg-raised/50 px-3 py-1.5">
					<span class="truncate">{playerName}</span>
					<span class="tabular-nums">{formatPercent(accuracy)}</span>
				</li>
			{/each}
		</ol>
	</section>
{/snippet}

<article class="panel flex flex-col p-0! fit:h-full fit:min-h-[30rem]">
	{@render head()}
	<div
		class="grid gap-x-5 gap-y-5 p-4 fit:min-h-0 fit:flex-1 fit:grid-cols-[minmax(0,1fr)_23rem] fit:grid-rows-[minmax(0,1fr)]"
	>
		<div class="flex min-h-0 min-w-0 flex-col gap-3">
			<LevelPreviewSlot
				{level}
				source={resolve(`admin/verification/charts/${subject.chartId}`)}
				difficulty="{subject.characteristic}/{subject.difficulty}"
				class="aspect-video fit:aspect-auto fit:min-h-40 fit:flex-1"
				{watched}
				{ghost}
				onshow={watch}
				onunwatch={closeReplay}
			/>
			{#if entry.kind === 'play'}
				<PlayScales play={entry.play}>
					{#if !entry.play.hasRecording}
						<span class="text-sm text-muted">The recording is deleted</span>
					{:else if isReplayClosed}
						<button type="button" class="text-link cursor-pointer text-sm" onclick={watch}>
							Watch the play
						</button>
					{/if}
				</PlayScales>
			{/if}
		</div>
		<div
			class="flex min-h-0 min-w-0 flex-col gap-2 fit:-m-2 fit:[scrollbar-width:thin] fit:overflow-y-auto fit:p-2"
		>
			{#if entry.kind === 'play'}
				<ReviewedPlayer play={entry.play} excludeAction={actionAddress('exclude')} />
				{#if entry.play.similar}
					<SimilarPlayNotice similar={entry.play.similar} bind:isShown={isGhostShown} />
				{/if}
				{@render reports(entry.play.reports)}
			{:else if entry.chart.best.length > 0}
				{@render bestPlays(entry.chart)}
			{/if}
			{#if entry.decidedBy && entry.decidedAt}
				<p class="rounded-md bg-raised/50 px-3 py-2 text-sm break-words">
					<span class="block text-muted">
						{entry.decidedBy}, {formatDate(entry.decidedAt)} UTC
					</span>
					{entry.note}
				</p>
			{/if}
			{#key entry.id + entry.state}
				<ReviewDecision {entry} title={subject.title} {addressee} {actionAddress} />
			{/key}
		</div>
	</div>
</article>
