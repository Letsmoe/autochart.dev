<!-- @component What one account did in the last 90 days. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import { Button } from '#lib/components/ui/index.ts';
	import {
		activityActions,
		type ActivityAction,
		type ActivityEntry,
		type ActivityTimeline,
		type ActivityTotals,
		type DayCount
	} from '#lib/shared/activity.ts';
	import DayChart from './DayChart.svelte';
	import NumberList from './NumberList.svelte';

	interface Props {
		accountId: string;
		activity: {
			page: number;
			totals: ActivityTotals;
			days: DayCount[];
			timeline: ActivityTimeline;
			hasObjected: boolean;
		};
	}

	let { accountId, activity }: Props = $props();

	let activeDays = $derived(activity.days.filter(({ count }) => count > 0).length);
	let totals = $derived(
		Object.entries(activity.totals)
			.sort(([, first], [, second]) => second - first)
			.map(([action, value]) => ({ name: activityActions[action as ActivityAction], value }))
	);

	function subjectAddress({ kind, id }: NonNullable<ActivityEntry['subject']>) {
		return resolve(`${kind}s/${id}`);
	}

	function pageAddress(page: number) {
		return resolve(`admin/accounts/${accountId}?page=${page}`);
	}
</script>

{#if activity.hasObjected}
	<p class="panel mt-5">This account objected to the activity log.</p>
{:else}
	<div class="mt-5 grid items-start gap-5 lg:grid-cols-3">
		<section class="panel lg:col-span-2" aria-labelledby="timeline-heading">
			<h2 id="timeline-heading" class="mb-3 text-2xl">Activity</h2>
			<ol class="flex flex-col text-sm">
				{#each activity.timeline.entries as { action, at, subject }, index (index)}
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
			{#if activity.page > 0 || activity.timeline.hasMore}
				<nav aria-label="Pages" class="mt-4 flex justify-center gap-3" data-sveltekit-noscroll>
					{#if activity.page > 0}
						<Button variant="secondary" size="small" href={pageAddress(activity.page - 1)}>
							Newer
						</Button>
					{/if}
					{#if activity.timeline.hasMore}
						<Button variant="secondary" size="small" href={pageAddress(activity.page + 1)}>
							Older
						</Button>
					{/if}
				</nav>
			{/if}
		</section>
		<div class="flex min-w-0 flex-col gap-5">
			<DayChart title="Actions" days={activity.days} color="#1fa3e0" />
			<NumberList
				title="In 90 days"
				numbers={[{ name: 'Active days in the last 30', value: activeDays }, ...totals]}
			/>
		</div>
	</div>
{/if}
