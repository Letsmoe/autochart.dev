<!-- @component The way between the admin pages, and the refusal of the last form. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Notice from '#lib/components/site/Notice.svelte';
	import { holdsPermission, type Permission } from '#lib/shared/permissions.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const overview = resolve('admin');

	function may(permission: Permission): boolean {
		return holdsPermission(data.user, permission);
	}

	let sections = $derived(
		[
			{ path: overview, label: 'Overview', waiting: 0, shown: true },
			{
				path: resolve('admin/reports'),
				label: 'Reports',
				waiting: data.openWork.reports || 0,
				shown: may('reports')
			},
			{
				path: resolve('admin/takedowns'),
				label: 'Takedowns',
				waiting: data.openWork.takedowns || 0,
				shown: may('takedowns')
			},
			{
				path: resolve('admin/verification'),
				label: 'Rankings',
				waiting: data.openWork.verification || 0,
				shown: may('scores')
			},
			{ path: resolve('admin/songs'), label: 'Blocked songs', waiting: 0, shown: may('songs') },
			{
				path: resolve('admin/challenges'),
				label: 'Challenges',
				waiting: 0,
				shown: data.user?.role === 'admin'
			},
			{ path: resolve('admin/accounts'), label: 'Accounts', waiting: 0, shown: may('accounts') },
			{
				path: resolve('admin/statistics'),
				label: 'Statistics',
				waiting: 0,
				shown: may('statistics')
			},
			{ path: resolve('admin/levels'), label: 'Levels', waiting: 0, shown: may('levels') },
			{ path: resolve('admin/log'), label: 'Log', waiting: 0, shown: may('log') },
			{ path: resolve('admin/team'), label: 'Team', waiting: 0, shown: data.user?.role === 'admin' }
		].filter((section) => section.shown)
	);
	let refusal = $derived((page.form as { message?: string } | null)?.message);

	function marker(path: string) {
		const { pathname } = page.url;
		if (pathname === path) return 'page';
		if (path !== overview && pathname.startsWith(`${path}/`)) return 'page';
		return undefined;
	}
</script>

<nav aria-label="Admin" class="panel mb-5 flex shrink-0 flex-wrap gap-1 px-2! py-1.5!">
	{#each sections as { path, label, waiting } (path)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- one of `sections` -->
		<a
			href={path}
			aria-current={marker(path)}
			class="menu-text glow press flex items-center gap-2 rounded-md px-3 pt-2 pb-1.5 text-xl text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink"
		>
			{label}
			{#if waiting > 0}
				<span
					class="rounded-full bg-hand-left-strong px-2 pt-0.5 text-base text-white tabular-nums"
				>
					{waiting}<span class="sr-only"> waiting</span>
				</span>
			{/if}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
</nav>
{#if refusal}
	<div class="mb-4"><Notice kind="error">{refusal}</Notice></div>
{/if}
{@render children()}
