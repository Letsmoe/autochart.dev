<!-- @component The staff's start page: what waits, how the site is doing and what happened last. -->
<script lang="ts">
	import ChartBarIcon from 'phosphor-svelte/lib/ChartBarIcon';
	import FlagIcon from 'phosphor-svelte/lib/FlagIcon';
	import ProhibitIcon from 'phosphor-svelte/lib/ProhibitIcon';
	import RankingIcon from 'phosphor-svelte/lib/RankingIcon';
	import ScalesIcon from 'phosphor-svelte/lib/ScalesIcon';
	import UserIcon from 'phosphor-svelte/lib/UserIcon';
	import { resolve } from '$app/paths';
	import ActivityList from '#lib/components/admin/ActivityList.svelte';
	import DayChart from '#lib/components/admin/DayChart.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import {
		allPermissions,
		holdsPermission,
		permissions as permissionTexts
	} from '#lib/shared/permissions.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let totals = $derived(
		[
			{ name: 'Public levels', value: data.overview.totals.publicLevels },
			{ name: 'Downloads', value: data.overview.totals.downloads },
			{ name: 'Accounts', value: data.overview.totals.accounts },
			{ name: 'Suspended', value: data.overview.totals.suspendedAccounts },
			{ name: 'Blocked songs', value: data.overview.totals.blockedSongs }
		].filter((total) => total.value !== undefined)
	);
	let waiting = $derived(Object.values(data.openWork).reduce((sum, count) => sum + count, 0));
	let ownRights = $derived(
		allPermissions
			.filter((permission) => holdsPermission(data.user, permission))
			.map((permission) => permissionTexts[permission].label)
	);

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
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:25%] [--lean:9deg] lg:grid-cols-[1fr_1.35fr_1fr] fit:pt-[1.5dvh] fit:pb-[5dvh]"
>
	<div class="lean-left scroll-box flex min-w-0 flex-col gap-5 max-lg:order-2">
		{#if totals.length > 0}
			<section class="panel" aria-labelledby="numbers-heading">
				<h2 id="numbers-heading" class="mb-3 text-2xl">The site</h2>
				<dl class="flex flex-col gap-2">
					{#each totals as { name, value } (name)}
						<div class="flex items-baseline justify-between gap-4 border-b border-white/8 pb-1.5">
							<dt class="text-sm text-muted">{name}</dt>
							<dd class="menu-text text-3xl">{value?.toLocaleString('en')}</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/if}
		{#if data.overview.uploads}
			<DayChart title="New levels" days={data.overview.uploads} color="#1fa3e0" />
		{/if}
	</div>

	<div>
		<h1 class="mb-4 text-center text-4xl">{waitingText(waiting)}</h1>
		<nav aria-label="Admin pages" class="grid gap-3 sm:grid-cols-2">
			{#if holdsPermission(data.user, 'reports')}
				<MenuTile
					icon={FlagIcon}
					href={resolve('admin/reports')}
					label="Reports"
					color="red"
					badge={data.openWork.reports}
				/>
			{/if}
			{#if holdsPermission(data.user, 'takedowns')}
				<MenuTile
					icon={ScalesIcon}
					href={resolve('admin/takedowns')}
					label="Takedowns"
					color="blue"
					badge={data.openWork.takedowns}
				/>
			{/if}
			{#if holdsPermission(data.user, 'scores')}
				<MenuTile
					icon={RankingIcon}
					href={resolve('admin/verification')}
					label="Rankings"
					color="red"
					badge={data.openWork.verification}
					small
				/>
			{/if}
			{#if holdsPermission(data.user, 'statistics')}
				<MenuTile
					icon={ChartBarIcon}
					href={resolve('admin/statistics')}
					label="Statistics"
					color="blue"
					small
				/>
			{/if}
			{#if holdsPermission(data.user, 'songs')}
				<MenuTile
					icon={ProhibitIcon}
					href={resolve('admin/songs')}
					label="Blocked songs"
					color="red"
					small
				/>
			{/if}
			{#if holdsPermission(data.user, 'accounts')}
				<MenuTile
					icon={UserIcon}
					href={resolve('admin/accounts')}
					label="Accounts"
					color="blue"
					small
				/>
			{/if}
		</nav>
		{#if data.user?.role === 'moderator'}
			<p class="mt-4 text-center text-sm text-muted">Your rights: {ownRights.join(', ')}.</p>
		{/if}
	</div>

	<div class="lean-right scroll-box flex min-w-0 flex-col gap-5 max-lg:order-3">
		{#if data.overview.signUps}
			<DayChart title="New accounts" days={data.overview.signUps} color="#ff2d8e" />
		{/if}
		{#if data.activities}
			<section class="panel" aria-labelledby="activity-heading">
				<h2 id="activity-heading" class="mb-3 text-2xl">Last decisions</h2>
				<ActivityList activities={data.activities} compact />
			</section>
		{/if}
	</div>
</div>
