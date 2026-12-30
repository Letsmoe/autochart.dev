<!-- @component Levels and plays a person looks at before they count in the rankings, one at a time. -->
<script lang="ts">
	import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import { resolve } from '$app/paths';
	import ExcludedPlayers from '#lib/components/rankings/ExcludedPlayers.svelte';
	import VerificationCard from '#lib/components/rankings/VerificationCard.svelte';
	import type { VerificationKind, VerificationState } from '#lib/shared/rankings/rankingRules.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const states: { value: VerificationState; label: string }[] = [
		{ value: 'waiting', label: 'Waiting' },
		{ value: 'postponed', label: 'Later' },
		{ value: 'confirmed', label: 'Confirmed' },
		{ value: 'rejected', label: 'Removed' }
	];
	const kinds: { value: VerificationKind | undefined; label: string }[] = [
		{ value: undefined, label: 'All' },
		{ value: 'chart', label: 'Levels' },
		{ value: 'play', label: 'Plays' }
	];
	const linkClass =
		'menu-text glow press rounded-md px-3 pt-1.5 pb-1 text-lg text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink';
	const arrowClass =
		'glow press grid size-9 place-items-center rounded-md border border-line bg-raised/60 text-ink';

	let isWatching = $state(false);

	function addressOf(state: VerificationState, kind: VerificationKind | undefined, page = 0) {
		let filter = '';
		if (kind !== undefined) filter = `&kind=${kind}`;
		return resolve(`admin/verification?state=${state}${filter}&page=${page}`);
	}

	function actionAddress(name: string) {
		let kind = '';
		if (data.kind !== undefined) kind = `&kind=${data.kind}`;
		return `?/${name}&state=${data.state}${kind}&page=${data.page}`;
	}

	function marker(isShown: boolean) {
		if (isShown) return 'page';
		return undefined;
	}
</script>

<svelte:head>
	<title>Check for the rankings · AutoChart</title>
</svelte:head>

{#snippet arrow(label: string, page: number, Icon: typeof CaretLeftIcon)}
	{#if page >= 0 && page < data.total}
		<a href={addressOf(data.state, data.kind, page)} aria-label={label} class={arrowClass}>
			<Icon weight="bold" class="size-4" aria-hidden="true" />
		</a>
	{:else}
		<span class={[arrowClass, 'opacity-30']} aria-hidden="true">
			<Icon weight="bold" class="size-4" />
		</span>
	{/if}
{/snippet}

<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in `addressOf` -->
<div class="mb-3 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
	<h1 class="pt-1 text-3xl">Check for the rankings</h1>
	<nav aria-label="State" class="flex flex-wrap gap-1">
		{#each states as { value, label } (value)}
			<a
				href={addressOf(value, data.kind)}
				aria-current={marker(value === data.state)}
				class={linkClass}
			>
				{label}
			</a>
		{/each}
	</nav>
	<nav aria-label="Kind" class="flex flex-wrap gap-1">
		{#each kinds as { value, label } (label)}
			<a
				href={addressOf(data.state, value)}
				aria-current={marker(value === data.kind)}
				class={linkClass}
			>
				{label}
			</a>
		{/each}
	</nav>
	<div class="ml-auto flex items-center gap-3">
		<ExcludedPlayers players={data.excluded} readmitAction={actionAddress('readmit')} />
		{#if data.total > 0}
			<nav aria-label="Pages" class="flex items-center gap-2">
				{@render arrow('Previous', data.page - 1, CaretLeftIcon)}
				<span class="menu-text min-w-14 text-center text-lg tabular-nums">
					{data.page + 1} of {data.total}
				</span>
				{@render arrow('Next', data.page + 1, CaretRightIcon)}
			</nav>
		{/if}
	</div>
</div>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
<div class="fills grid grid-cols-1">
	<div class="scroll-box fit:h-full">
		{#if data.entry}
			<VerificationCard entry={data.entry} {actionAddress} bind:isWatching />
		{:else}
			<p class="panel text-muted">Nothing here.</p>
		{/if}
	</div>
</div>
