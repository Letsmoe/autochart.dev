<!-- @component One account for admins: its strikes, a suspension, and its levels. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AdminLevelRow from '#lib/components/admin/AdminLevelRow.svelte';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import StrikeList from '#lib/components/site/StrikeList.svelte';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import type { SaberCard } from '#lib/shared/sabers.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const periods = [
		{ value: '1', label: 'For a day' },
		{ value: '7', label: 'For a week' },
		{ value: '30', label: 'For 30 days' },
		{ value: '365', label: 'For a year' },
		{ value: '0', label: 'For good' }
	];

	let account = $derived(data.account);
	let isAdmin = $derived(account.role === 'admin');
	let suspendedPeriod = $derived.by(() => {
		if (!account.suspendedUntil) return 'without an end';
		return `until ${formatDate(account.suspendedUntil)} UTC`;
	});
</script>

<PageTitle title={account.name} back="/admin/accounts" />

{#snippet models(name: string, cards: SaberCard[])}
	{#if cards.length > 0}
		<section class="panel mt-5" aria-label={name}>
			<h2 class="mb-3 text-2xl">{name}</h2>
			<ul class="flex flex-col gap-1 text-sm">
				{#each cards as card (card.id)}
					<li>
						<a href={resolve(`${card.kind}s/${card.id}`)} class="text-link">{card.title}</a>
						<span class="text-muted">
							· {card.visibility}
							{#if card.moderation !== 'visible'}· {card.moderation} by a moderator{/if}
							{#if card.takenDown}· taken down{/if}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/snippet}

<div class="fills grid grid-cols-1">
	<div class="scroll-box">
		<div class="grid items-start gap-5 lg:grid-cols-3">
			<section class="panel" aria-labelledby="account-heading">
				<h2 id="account-heading" class="mb-3 text-2xl">Account</h2>
				<dl class="flex flex-col gap-2 text-sm">
					<div>
						<dt class="text-muted">Mail address</dt>
						<dd class="break-all">
							{account.email}{#if !account.emailVerified}, not confirmed{/if}
						</dd>
					</div>
					<div>
						<dt class="text-muted">Joined</dt>
						<dd>{formatDate(account.createdAt)} UTC</dd>
					</div>
					<div>
						<dt class="text-muted">Levels</dt>
						<dd>{data.levels.length}</dd>
					</div>
				</dl>
				<p class="mt-3 text-sm">
					<a href={resolve(`users/${account.id}`)} class="text-link">Public profile</a>
				</p>
			</section>

			<section class="panel" aria-labelledby="strikes-heading">
				<h2 id="strikes-heading" class="mb-3 text-2xl">Strikes</h2>
				<StrikeList strikes={data.strikes}>
					{#snippet action(id)}
						<form method="post" action="?/revoke" {@attach enhance()}>
							<input type="hidden" name="targetId" value={id} />
							<Button type="submit" variant="secondary" size="small">Take back</Button>
						</form>
					{/snippet}
				</StrikeList>
				{#if !isAdmin}
					<form
						method="post"
						action="?/strike"
						class="mt-3 flex flex-col gap-3"
						{@attach enhance()}
					>
						<input type="hidden" name="targetId" value={account.id} />
						<Field
							label="Reason"
							name="note"
							required
							maxlength={1000}
							hint="The account holder gets it by mail."
						/>
						<Button type="submit" variant="danger" size="small">Give a strike</Button>
					</form>
				{/if}
			</section>

			<section class="panel" aria-labelledby="ban-heading">
				<h2 id="ban-heading" class="mb-3 text-2xl">Suspension</h2>
				{#if account.suspended}
					<p class="mb-3 text-sm break-words">
						Suspended {suspendedPeriod}. {account.suspensionReason}
					</p>
					<form method="post" action="?/lift" class="flex flex-col gap-3" {@attach enhance()}>
						<input type="hidden" name="targetId" value={account.id} />
						<Field label="Note for the log" name="note" maxlength={1000} />
						<Button type="submit" size="small">Lift suspension</Button>
						{#if account.suspendedBy === 'strikes'}
							<p class="text-sm text-muted">This also forgives the strikes so far.</p>
						{/if}
					</form>
				{:else if isAdmin}
					<p class="text-sm text-muted">Admins cannot be suspended.</p>
				{:else}
					<form method="post" action="?/suspend" class="flex flex-col gap-3" {@attach enhance()}>
						<input type="hidden" name="targetId" value={account.id} />
						<Select label="How long" name="days" options={periods} value="7" />
						<Field
							label="Reason"
							name="note"
							required
							maxlength={1000}
							hint="The account holder gets it by mail and sees it when signing in."
						/>
						<Button type="submit" variant="danger" size="small">Suspend</Button>
						<p class="text-sm text-muted">Signs the account out and takes its levels offline.</p>
					</form>
				{/if}
			</section>
		</div>

		<section class="panel mt-5" aria-labelledby="levels-heading">
			<h2 id="levels-heading" class="mb-3 text-2xl">Levels</h2>
			<ul class="flex flex-col gap-2">
				{#each data.levels as level (level.id)}
					<AdminLevelRow {level} />
				{:else}
					<li class="text-muted">None.</li>
				{/each}
			</ul>
		</section>

		{@render models('Sabers', data.sabers)}
		{@render models('Shapes', data.shapes)}
	</div>
</div>
