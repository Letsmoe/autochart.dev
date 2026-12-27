<!-- @component An entry of the verification queue: what a moderator needs to decide on it, and the decision. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import {
		difficultyLabel,
		formatAge,
		formatDate,
		formatDuration
	} from '#lib/components/site/formatting.ts';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import { grooveOf } from '#lib/shared/rankings/groove.ts';
	import { measureTexts, playFlags } from '#lib/shared/rankings/playFlags.ts';
	import { verificationReasons } from '#lib/shared/rankings/rankingRules.ts';
	import type {
		VerificationChart,
		VerificationEntry,
		VerificationPlay
	} from '#lib/shared/rankings/verification.ts';
	import { formatGroove, formatPercent } from './numbers';

	interface Props {
		entry: VerificationEntry;
		/** The address of a form action that keeps the filter of the list. */
		actionAddress: (name: string) => string;
	}

	let { entry, actionAddress }: Props = $props();

	let subject = $derived.by(() => {
		if (entry.kind === 'chart') return entry.chart;
		return entry.play;
	});
	let isOpen = $derived(entry.state === 'waiting' || entry.state === 'postponed');
	let labels = $derived.by(() => {
		if (entry.kind === 'chart') return { confirm: 'Fair to rank', reject: 'Exclude from ranking' };
		return { confirm: 'Confirm play', reject: 'Remove play' };
	});

	function measureRows(measures: Record<string, number>): [string, string][] {
		return Object.entries(measures)
			.filter(([name]) => name in measureTexts)
			.map(([name, value]) => {
				const { label, unit, factor, digits } = measureTexts[name];
				return [label, `${(value * factor).toFixed(digits)} ${unit}`.trim()];
			});
	}
</script>

{#snippet numbers(rows: [string, string][])}
	<dl class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-4 gap-y-2 text-sm">
		{#each rows as [label, value] (label)}
			<div>
				<dt class="text-muted">{label}</dt>
				<dd class="tabular-nums">{value}</dd>
			</div>
		{/each}
	</dl>
{/snippet}

{#snippet chartDetails(chart: VerificationChart)}
	{@render numbers([
		['Stars', chart.stars.toFixed(2)],
		['Mapper', chart.authorName],
		['Version', String(chart.versionNumber)],
		['Length played', formatDuration(Math.round(chart.playedSeconds))],
		['Notes', chart.noteCount.toLocaleString('en')],
		['Notes a second', (chart.noteCount / Math.max(1, chart.playedSeconds)).toFixed(1)],
		['Players', String(chart.playerCount)]
	])}
	{#if chart.best.length > 0}
		<p class="text-sm">
			<span class="text-muted">Best so far:</span>
			{chart.best
				.map(({ playerName, accuracy }) => `${playerName} ${formatPercent(accuracy)}`)
				.join(', ')}
		</p>
	{/if}
{/snippet}

{#snippet playDetails(play: VerificationPlay)}
	{@render numbers([
		['Score', play.score.toLocaleString('en')],
		['Accuracy', formatPercent(play.accuracy)],
		['Misses', String(play.missCount)],
		['Groove, if it counts', formatGroove(grooveOf(play.stars, play.accuracy))],
		['Stars', play.stars.toFixed(2)],
		['Received', formatAge(play.receivedAt)]
	])}
	{#if play.flags.length > 0}
		<ul class="list-disc pl-5 text-sm text-hand-left">
			{#each play.flags as flag (flag)}<li>{playFlags[flag]}</li>{/each}
		</ul>
	{/if}
	{#each play.reports as report, index (index)}
		<blockquote class="border-l-2 border-hand-left pl-3 text-sm break-words">{report}</blockquote>
	{/each}
	<details class="text-sm">
		<summary class="cursor-pointer text-muted hover:text-ink">Numbers of the checks</summary>
		<div class="mt-2">{@render numbers(measureRows(play.measures))}</div>
	</details>
	{#if play.others.length > 0}
		<details class="text-sm">
			<summary class="cursor-pointer text-muted hover:text-ink">Other plays of this player</summary>
			<ul class="mt-2 flex flex-col gap-1">
				{#each play.others as other, index (index)}
					<li>
						{other.title} ({difficultyLabel(other.difficulty)}) ·
						{formatPercent(other.accuracy)} · {formatGroove(other.groove)} groove ·
						{formatAge(other.receivedAt)}
						{#if other.flags.length > 0}
							<span class="text-hand-left">· {other.flags.length} flagged</span>
						{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	<p class="flex flex-wrap gap-x-4 text-sm">
		{#if play.hasRecording}
			<a
				href={resolve(`admin/verification/recordings/${play.id}`)}
				class="text-link"
				download
				data-sveltekit-reload
			>
				Download the recording
			</a>
		{:else}
			<span class="text-muted">The recording is deleted.</span>
		{/if}
	</p>
{/snippet}

<article class="panel grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
	<div class="flex min-w-0 flex-col gap-3">
		<div>
			<h2 class="text-2xl break-words">
				{#if entry.kind === 'play'}
					<a href={resolve(`users/${entry.play.playerId}`)}>{entry.play.playerName}</a> on
				{/if}
				<a href={resolve(`levels/${subject.levelId}`)}>{subject.title}</a>
			</h2>
			<p class="text-sm text-muted">
				{difficultyLabel(subject.difficulty)}
				{#if subject.characteristic !== 'Standard'}· {subject.characteristic}{/if}
				· {entry.reasons.map((reason) => verificationReasons[reason]).join(', ')}
			</p>
		</div>
		{#if entry.kind === 'chart'}
			{@render chartDetails(entry.chart)}
		{:else}
			{@render playDetails(entry.play)}
		{/if}
	</div>

	<div class="flex flex-col gap-4">
		{#if entry.decidedBy && entry.decidedAt}
			<p class="text-sm break-words">
				{entry.decidedBy}, {formatDate(entry.decidedAt)} UTC: {entry.note}
			</p>
		{/if}
		<form
			method="post"
			action={actionAddress('decide')}
			class="flex flex-col gap-3"
			{@attach enhance()}
		>
			<input type="hidden" name="targetId" value={entry.id} />
			<input type="hidden" name="seenState" value={entry.state} />
			<Field label="Reason, for the log" name="note" maxlength={1000} required />
			<div class="flex flex-wrap gap-2">
				{#if isOpen}
					<Button type="submit" size="small" name="state" value="confirmed">
						{labels.confirm}
					</Button>
					<Button type="submit" size="small" variant="danger" name="state" value="rejected">
						{labels.reject}
					</Button>
				{/if}
				{#if entry.state === 'waiting'}
					<Button type="submit" size="small" variant="ghost" name="state" value="postponed">
						Later
					</Button>
				{:else}
					<Button type="submit" size="small" variant="secondary" formaction={actionAddress('undo')}>
						Back to waiting
					</Button>
				{/if}
			</div>
		</form>
		{#if entry.kind === 'play' && !entry.play.isPlayerExcluded}
			<details class="text-sm">
				<summary class="cursor-pointer text-muted hover:text-ink">Exclude the player</summary>
				<form
					method="post"
					action={actionAddress('exclude')}
					class="mt-3 flex flex-col gap-3"
					{@attach enhance()}
				>
					<input type="hidden" name="targetId" value={entry.play.playerId} />
					<Field label="Reason, for the log" name="note" maxlength={1000} required />
					<Button type="submit" size="small" variant="danger" class="self-start">
						Exclude from all rankings
					</Button>
				</form>
			</details>
		{:else if entry.kind === 'play'}
			<p class="text-sm text-muted">This player is excluded.</p>
		{/if}
	</div>
</article>
