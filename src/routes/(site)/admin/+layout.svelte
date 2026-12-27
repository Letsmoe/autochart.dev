<!-- @component The way between the admin pages, and the refusal of the last form. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Notice from '#lib/components/site/Notice.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const overview = resolve('admin');
	let sections = $derived([
		{ path: overview, label: 'Overview', waiting: 0 },
		{ path: resolve('admin/reports'), label: 'Reports', waiting: data.openWork.reports },
		{ path: resolve('admin/takedowns'), label: 'Takedowns', waiting: data.openWork.takedowns },
		{ path: resolve('admin/songs'), label: 'Blocked songs', waiting: 0 },
		{ path: resolve('admin/accounts'), label: 'Accounts', waiting: 0 },
		{ path: resolve('admin/levels'), label: 'Levels', waiting: 0 },
		{ path: resolve('admin/log'), label: 'Log', waiting: 0 }
	]);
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
