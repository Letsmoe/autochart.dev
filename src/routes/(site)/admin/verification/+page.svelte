<!-- @component Levels and plays a person looks at before they count in the rankings, and excluded players. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import VerificationCard from '#lib/components/rankings/VerificationCard.svelte';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field } from '#lib/components/ui/index.ts';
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
		'menu-text glow press rounded-md px-4 pt-2 pb-1.5 text-xl text-muted no-underline hover:text-ink aria-[current=page]:bg-hand-right-strong/60 aria-[current=page]:text-ink';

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

<PageTitle title="Check for the rankings" back="/admin" />
<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in `addressOf` -->
<div class="mb-4 flex shrink-0 flex-wrap justify-between gap-2">
	<nav aria-label="State" class="flex flex-wrap gap-2">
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
	<nav aria-label="Kind" class="flex flex-wrap gap-2">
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
</div>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
<div class="fills grid grid-cols-1">
	<div class="scroll-box flex flex-col gap-4">
		{#each data.entries as entry (entry.id)}
			<VerificationCard {entry} {actionAddress} />
		{:else}
			<p class="panel text-muted">Nothing here.</p>
		{/each}
		{#if data.page > 0 || data.hasMore}
			<nav aria-label="Pages" class="flex justify-center gap-3">
				{#if data.page > 0}
					<Button variant="secondary" href={addressOf(data.state, data.kind, data.page - 1)}>
						Back
					</Button>
				{/if}
				{#if data.hasMore}
					<Button variant="secondary" href={addressOf(data.state, data.kind, data.page + 1)}>
						Next
					</Button>
				{/if}
			</nav>
		{/if}
		{#if data.excluded.length > 0}
			<section class="panel" aria-labelledby="excluded-heading">
				<h2 id="excluded-heading" class="mb-3 text-2xl">Excluded players</h2>
				<ul class="flex flex-col gap-4">
					{#each data.excluded as player (player.id)}
						<li class="flex flex-wrap items-end justify-between gap-3">
							<span>
								<a href={resolve(`users/${player.id}`)}>{player.name}</a>
								<span class="text-sm text-muted">
									· since {formatDate(player.excludedAt)} UTC
								</span>
							</span>
							<form
								method="post"
								action={actionAddress('readmit')}
								class="flex flex-wrap items-end gap-3"
								{@attach enhance()}
							>
								<input type="hidden" name="targetId" value={player.id} />
								<Field label="Reason, for the log" name="note" maxlength={1000} required />
								<Button type="submit" variant="secondary" size="small">Readmit</Button>
							</form>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>
