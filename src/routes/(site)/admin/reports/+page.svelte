<!-- @component The open reports about levels, sabers, patterns and profiles, and the history of the settled ones. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ReportQueue from '#lib/components/site/ReportQueue.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const openAddress = resolve('admin/reports');
	const settledAddress = resolve('admin/reports?show=settled');

	let lists = $derived([
		{ address: openAddress, label: 'Open', isShown: !data.showsSettled },
		{ address: settledAddress, label: 'Settled', isShown: data.showsSettled }
	]);
</script>

<PageTitle title="Reports" back="/admin" />
<nav aria-label="Reports" class="mb-4 flex shrink-0 gap-2">
	{#each lists as { address, label, isShown } (address)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- one of `lists` -->
		<a
			href={address}
			aria-current={isShown ? 'page' : undefined}
			class="menu-text glow press rounded-md px-4 pt-2 pb-1.5 text-xl text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink"
		>
			{label}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
</nav>
<div class="fills grid grid-cols-1">
	<div class="scroll-box flex flex-col gap-4">
		<ReportQueue reports={data.reports} settled={data.showsSettled} viewer={data.user} />
		{#if data.page > 0 || data.hasMore}
			<nav aria-label="Pages" class="flex justify-center gap-3">
				{#if data.page > 0}
					<Button variant="secondary" href="{settledAddress}&page={data.page - 1}">Newer</Button>
				{/if}
				{#if data.hasMore}
					<Button variant="secondary" href="{settledAddress}&page={data.page + 1}">Older</Button>
				{/if}
			</nav>
		{/if}
	</div>
</div>
