<!-- @component The admin's start page: what waits, how the site is doing and what happened last. -->
<script lang="ts">
	import FlagIcon from 'phosphor-svelte/lib/FlagIcon';
	import ProhibitIcon from 'phosphor-svelte/lib/ProhibitIcon';
	import ScalesIcon from 'phosphor-svelte/lib/ScalesIcon';
	import UserIcon from 'phosphor-svelte/lib/UserIcon';
	import { resolve } from '$app/paths';
	import ActivityList from '#lib/components/admin/ActivityList.svelte';
	import DayChart from '#lib/components/admin/DayChart.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let totals = $derived([
		['Public levels', data.overview.totals.publicLevels],
		['Downloads', data.overview.totals.downloads],
		['Accounts', data.overview.totals.accounts],
		['Suspended', data.overview.totals.suspendedAccounts],
		['Blocked songs', data.overview.totals.blockedSongs]
	] as const);
	let waiting = $derived(data.openWork.reports + data.openWork.takedowns);

	function waitingText(count: number): string {
		if (count === 0) return 'Nothing is waiting for you.';
		if (count === 1) return 'One thing is waiting for you.';
		return `${count} things are waiting for you.`;
	}
</script>

<svelte:head>
	<title>Admin · AutoChart</title>
</svelte:head>

<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:13deg] lg:grid-cols-[1fr_1.35fr_1fr] fit:pb-6"
>
	<div class="lean-left scroll-box flex min-w-0 flex-col gap-5 max-lg:order-2">
		<section class="panel" aria-labelledby="numbers-heading">
			<h2 id="numbers-heading" class="mb-3 text-2xl">The site</h2>
			<dl class="flex flex-col gap-2">
				{#each totals as [name, value] (name)}
					<div class="flex items-baseline justify-between gap-4 border-b border-white/8 pb-1.5">
						<dt class="text-sm text-muted">{name}</dt>
						<dd class="menu-text text-3xl">{value.toLocaleString('en')}</dd>
					</div>
				{/each}
			</dl>
		</section>
		<DayChart title="New levels" days={data.overview.uploads} color="#1fa3e0" />
	</div>

	<div>
		<h1 class="mb-4 text-center text-4xl">{waitingText(waiting)}</h1>
		<nav aria-label="Admin pages" class="grid gap-3 sm:grid-cols-2">
			<MenuTile
				icon={FlagIcon}
				href={resolve('admin/reports')}
				label="Reports"
				color="red"
				badge={data.openWork.reports}
			/>
			<MenuTile
				icon={ScalesIcon}
				href={resolve('admin/takedowns')}
				label="Takedowns"
				color="blue"
				badge={data.openWork.takedowns}
			/>
			<MenuTile
				icon={ProhibitIcon}
				href={resolve('admin/songs')}
				label="Blocked songs"
				color="red"
				small
			/>
			<MenuTile
				icon={UserIcon}
				href={resolve('admin/accounts')}
				label="Accounts"
				color="blue"
				small
			/>
		</nav>
	</div>

	<div class="lean-right scroll-box flex min-w-0 flex-col gap-5 max-lg:order-3">
		<DayChart title="New accounts" days={data.overview.signUps} color="#ff2d8e" />
		<section class="panel" aria-labelledby="activity-heading">
			<h2 id="activity-heading" class="mb-3 text-2xl">Last decisions</h2>
			<ActivityList activities={data.activities} compact />
		</section>
	</div>
</div>
