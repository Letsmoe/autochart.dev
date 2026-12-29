<!-- @component How the player gets better over the weeks. Only they see it. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import ProgressConsent from '#lib/components/rankings/ProgressConsent.svelte';
	import RankingConsent from '#lib/components/rankings/RankingConsent.svelte';
	import WeekChart from '#lib/components/rankings/WeekChart.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import {
		minimumPlaysShown,
		progressRanges,
		type ProgressWeek
	} from '#lib/shared/rankings/progress.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** The hand colours, a step darker so that both lines weigh the same on the panel. */
	const handColors = { left: '#d93a68', right: '#1b93d1' };
	const singleColor = '#9a75e8';

	const shares = { leastSpan: 0.04, most: 1 };
	const counts = { leastSpan: 1, most: Infinity };

	let progress = $derived(data.progress);
	let hasEnoughPlays = $derived(Boolean(progress && progress.playCount >= minimumPlaysShown));
	let weeks = $derived(progress?.weeks || []);
	let weekStarts = $derived(weeks.map(({ weekStart }) => weekStart));

	function lineOf(
		name: string,
		color: string,
		valueOf: (week: ProgressWeek) => number | undefined
	) {
		return { name, color, values: weeks.map(valueOf) };
	}

	function oneDecimal(value: number): string {
		return value.toFixed(1);
	}

	function percent(share: number): string {
		return `${(share * 100).toFixed(1)}%`;
	}

	function currentOf(range: string): 'page' | undefined {
		if (range !== data.range) return undefined;
		return 'page';
	}

	function missingPlaysText(playCount: number): string {
		const missing = minimumPlaysShown - playCount;
		if (missing === 1) return 'One more play and your progress shows up here.';
		return `${missing} more plays and your progress shows up here.`;
	}
</script>

<PageTitle title="Your progress" back="/users/{data.user?.id}" />
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

{#if !data.participation.hasAgreed}
	<div class="max-w-xl"><RankingConsent participation={data.participation} /></div>
{:else if !progress}
	<div class="max-w-xl">
		<ProgressConsent isAllowed={data.participation.allowsProgress} />
	</div>
{:else if !hasEnoughPlays}
	<p class="panel menu-text w-fit text-2xl">{missingPlaysText(progress.playCount)}</p>
{:else}
	<div class="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
		<nav aria-label="Time range" class="panel flex w-fit flex-wrap gap-1 px-2! py-1.5!">
			{#each progressRanges as { id, label } (id)}
				<a
					href={resolve(`progress?range=${id}`)}
					aria-current={currentOf(id)}
					data-sveltekit-noscroll
					class="menu-text glow press rounded-md px-3 pt-2 pb-1.5 text-xl text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink"
				>
					{label}
				</a>
			{/each}
		</nav>
		<a href={resolve('settings/rankings')} class="text-link text-sm">Settings</a>
	</div>

	{#if progress.improvements.length > 0}
		<ul class="mb-4 flex shrink-0 flex-col gap-1" aria-label="What got better">
			{#each progress.improvements as sentence (sentence)}
				<li class="menu-text neon-text w-fit text-3xl">{sentence}</li>
			{/each}
		</ul>
	{/if}

	{#if weeks.length === 0}
		<p class="panel menu-text w-fit text-2xl">No plays in this time.</p>
	{:else}
		<div class="grid grid-cols-1 gap-4 pb-2 lg:grid-cols-2">
			<WeekChart
				title="Accuracy"
				{weekStarts}
				series={[lineOf('Accuracy', singleColor, (week) => week.accuracy)]}
				format={percent}
				scale={shares}
			/>
			<WeekChart
				title="Left and right hand"
				{weekStarts}
				series={[
					lineOf('Left', handColors.left, (week) => week.leftAccuracy),
					lineOf('Right', handColors.right, (week) => week.rightAccuracy)
				]}
				format={percent}
				scale={shares}
				emptyText="Shows with your next plays."
			/>
			<WeekChart
				title="Notes per second"
				{weekStarts}
				series={[lineOf('Notes per second', singleColor, (week) => week.notesPerSecond)]}
				format={oneDecimal}
				scale={counts}
			/>
			<WeekChart
				title="Stars"
				{weekStarts}
				series={[lineOf('Stars', singleColor, (week) => week.stars)]}
				format={oneDecimal}
				scale={counts}
			/>
		</div>
	{/if}
{/if}
