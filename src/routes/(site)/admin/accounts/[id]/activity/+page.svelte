<!-- @component One account in numbers, and what it did in the last 90 days. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import DayChart from '#lib/components/admin/DayChart.svelte';
	import NumberList from '#lib/components/admin/NumberList.svelte';
	import { formatGroove } from '#lib/components/rankings/numbers.ts';
	import { formatAge, formatDate } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import {
		activityActions,
		type ActivityAction,
		type ActivityEntry,
		type AccountStatistics
	} from '#lib/shared/activity.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let statistics = $derived(data.statistics);
	let activeDays = $derived(data.days.filter(({ count }) => count > 0).length);
	let totals = $derived(
		Object.entries(data.totals)
			.sort(([, first], [, second]) => second - first)
			.map(([action, value]) => ({ name: activityActions[action as ActivityAction], value }))
	);

	function megabytes(bytes: number): string {
		return `${(bytes / 1_000_000).toFixed(1)} MB`;
	}

	function ageOf(moment: string | undefined): string {
		if (moment === undefined) return 'Never';
		return formatAge(moment);
	}

	function rankingState({ ranking, isExcluded }: AccountStatistics): string {
		if (isExcluded) return 'Excluded';
		if (!ranking) return 'Has not agreed';
		return `${formatGroove(ranking.groove)} Groove`;
	}

	function subjectAddress({ kind, id }: NonNullable<ActivityEntry['subject']>) {
		return resolve(`${kind}s/${id}`);
	}

	function pageAddress(page: number) {
		return resolve(`admin/accounts/${data.account.id}/activity?page=${page}`);
	}

	let levelNumbers = $derived([
		{ name: 'Levels', value: statistics.levels.total },
		{ name: 'Of those public', value: statistics.levels.public },
		{ name: 'Unfinished', value: statistics.levels.unfinished },
		{ name: 'Downloads', value: statistics.levels.downloads },
		{ name: 'Thumbs up', value: statistics.levels.thumbsUp },
		{ name: 'Thumbs down', value: statistics.levels.thumbsDown }
	]);
	let playerNumbers = $derived([
		{ name: 'Leaderboards', value: rankingState(statistics) },
		{ name: 'Plays', value: statistics.plays.total },
		{ name: 'Of those unusual', value: statistics.plays.flagged },
		{ name: 'Last play', value: ageOf(statistics.plays.lastAt) },
		{ name: 'Headsets', value: statistics.headsets.count },
		{ name: 'Headset last seen', value: ageOf(statistics.headsets.lastSeenAt) }
	]);
	let otherNumbers = $derived([
		{ name: 'Joined', value: formatAge(data.account.createdAt) },
		{ name: 'Ratings given', value: statistics.given.ratings },
		{ name: 'Comments written', value: statistics.given.comments },
		{ name: 'Published levels', value: megabytes(statistics.storedBytes.levels) },
		{ name: 'Unfinished levels', value: megabytes(statistics.storedBytes.unfinished) },
		{ name: 'Headset songs', value: megabytes(statistics.storedBytes.headsetSongs) },
		{ name: 'Recorded plays', value: megabytes(statistics.storedBytes.recordings) }
	]);
</script>

<PageTitle title={data.account.name} back="/admin/accounts/{data.account.id}" />
<div class="fills grid grid-cols-1">
	<div class="scroll-box">
		<div class="grid items-start gap-5 lg:grid-cols-3">
			<NumberList title="Levels" numbers={levelNumbers} />
			<NumberList title="Playing" numbers={playerNumbers} />
			<NumberList title="Account and storage" numbers={otherNumbers} />
		</div>
		{#if data.hasObjected}
			<p class="panel mt-5">This account objected to the activity log.</p>
		{:else}
			<div class="mt-5 grid items-start gap-5 lg:grid-cols-3">
				<section class="panel lg:col-span-2" aria-labelledby="timeline-heading">
					<h2 id="timeline-heading" class="mb-3 text-2xl">What happened</h2>
					<ol class="flex flex-col text-sm">
						{#each data.timeline.entries as { action, at, subject }, index (index)}
							<li
								class="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-white/8 py-1.5"
							>
								<span class="min-w-0 break-words">
									{activityActions[action]}{#if subject?.title}:
										<a href={subjectAddress(subject)} class="text-link">{subject.title}</a>
									{:else if subject}
										<span class="text-muted">(deleted)</span>
									{/if}
								</span>
								<time datetime={at} class="text-muted">{formatDate(at)} UTC</time>
							</li>
						{:else}
							<li class="text-muted">Nothing in the last 90 days.</li>
						{/each}
					</ol>
					{#if data.page > 0 || data.timeline.hasMore}
						<nav aria-label="Pages" class="mt-4 flex justify-center gap-3">
							{#if data.page > 0}
								<Button variant="secondary" size="small" href={pageAddress(data.page - 1)}>
									Newer
								</Button>
							{/if}
							{#if data.timeline.hasMore}
								<Button variant="secondary" size="small" href={pageAddress(data.page + 1)}>
									Older
								</Button>
							{/if}
						</nav>
					{/if}
				</section>
				<div class="flex min-w-0 flex-col gap-5">
					<DayChart title="Actions" days={data.days} color="#1fa3e0" />
					<NumberList
						title="In 90 days"
						numbers={[{ name: 'Active days in the last 30', value: activeDays }, ...totals]}
					/>
				</div>
			</div>
		{/if}
	</div>
</div>
