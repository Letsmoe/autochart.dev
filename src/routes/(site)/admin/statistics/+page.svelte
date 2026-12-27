<!-- @component How the site is used: how many accounts are active, whether they come back, and who does the most. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import DayChart from '#lib/components/admin/DayChart.svelte';
	import NumberList from '#lib/components/admin/NumberList.svelte';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Like “3 of 12 (25 %)”. */
	function shareText(part: number, whole: number): string {
		if (whole === 0) return 'None yet';
		return `${part} of ${whole} (${Math.round((part / whole) * 100)} %)`;
	}

	let activeNumbers = $derived([
		{ name: 'Last 24 hours', value: data.active.day },
		{ name: 'Last 7 days', value: data.active.week },
		{ name: 'Last 30 days', value: data.active.month }
	]);
	let habits = $derived([
		{
			name: 'Back this week after last week',
			value: shareText(data.returning.returned, data.returning.before)
		},
		{
			name: 'Published a level after generating one, in 90 days',
			value: shareText(data.publishing.published, data.publishing.generated)
		}
	]);
</script>

<PageTitle title="Statistics" back="/admin" />
<div class="fills grid grid-cols-1">
	<div class="scroll-box">
		<div class="grid items-start gap-5 lg:grid-cols-2">
			<div class="flex min-w-0 flex-col gap-5">
				<NumberList title="Active accounts" numbers={activeNumbers} />
				<NumberList title="What they do next" numbers={habits} />
				<DayChart title="Actions" days={data.days} color="#1fa3e0" />
			</div>
			<section class="panel" aria-labelledby="busy-heading">
				<h2 id="busy-heading" class="mb-3 text-2xl">Most active in 30 days</h2>
				<ol class="flex flex-col">
					{#each data.busy as { id, name, count, lastActiveAt } (id)}
						<li class="border-t border-white/8">
							<a
								href={resolve(`admin/accounts/${id}/activity`)}
								class="flex flex-wrap items-baseline justify-between gap-x-4 rounded-md px-2 py-2 no-underline hover:bg-hand-right/15"
							>
								<strong class="menu-text min-w-0 truncate pt-1 pr-1 text-xl">{name}</strong>
								<span class="text-sm text-muted">
									{count.toLocaleString('en')} actions · {formatAge(lastActiveAt)}
								</span>
							</a>
						</li>
					{:else}
						<li class="text-muted">Nobody yet.</li>
					{/each}
				</ol>
			</section>
		</div>
	</div>
</div>
