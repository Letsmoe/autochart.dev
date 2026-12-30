<!-- @component One account for staff: its role, strikes, a suspension, its profile, its levels and what it does. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AccountNumbers from '#lib/components/admin/AccountNumbers.svelte';
	import AccountTimeline from '#lib/components/admin/AccountTimeline.svelte';
	import AdminLevelRow from '#lib/components/admin/AdminLevelRow.svelte';
	import RolePanel from '#lib/components/admin/RolePanel.svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ProfileModerationButtons from '#lib/components/site/ProfileModerationButtons.svelte';
	import StrikeList from '#lib/components/site/StrikeList.svelte';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import {
		concernsThemselves,
		holdsPermission,
		isOutOfReach,
		roleLabels
	} from '#lib/shared/permissions.ts';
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
	let isSelf = $derived(data.user?.id === account.id);
	let outOfReach = $derived(isOutOfReach(data.user, account));
	let showsProfileButtons = $derived(
		holdsPermission(data.user, 'profiles') && !concernsThemselves(data.user, account.id)
	);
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
					{#if account.email}
						<div>
							<dt class="text-muted">Mail address</dt>
							<dd class="break-all">
								{account.email}{#if !account.emailVerified}, not confirmed{/if}
							</dd>
						</div>
					{/if}
					<div>
						<dt class="text-muted">Joined</dt>
						<dd>{formatDate(account.createdAt)} UTC</dd>
					</div>
					<div>
						<dt class="text-muted">Levels</dt>
						<dd>{data.levels.length}</dd>
					</div>
					{#if account.role === 'admin' || account.role === 'moderator'}
						<div>
							<dt class="text-muted">Staff</dt>
							<dd>{roleLabels[account.role]}</dd>
						</div>
					{/if}
				</dl>
				<p class="mt-3 text-sm">
					<a href={resolve(`users/${account.id}`)} class="text-link">Public profile</a>
				</p>
			</section>

			{#if data.strikes}
				<section class="panel" aria-labelledby="strikes-heading">
					<h2 id="strikes-heading" class="mb-3 text-2xl">Strikes</h2>
					<StrikeList strikes={data.strikes}>
						{#snippet action(id)}
							{#if !outOfReach}
								<form method="post" action="?/revoke" {@attach enhance()}>
									<input type="hidden" name="targetId" value={id} />
									<Button type="submit" variant="secondary" size="small">Take back</Button>
								</form>
							{/if}
						{/snippet}
					</StrikeList>
					{#if !isAdmin && !outOfReach}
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
								hint="The account holder gets it as a message on the site and by mail."
							/>
							<Button type="submit" variant="danger" size="small">Give a strike</Button>
						</form>
					{/if}
				</section>
			{/if}

			{#if holdsPermission(data.user, 'suspensions')}
				<section class="panel" aria-labelledby="ban-heading">
					<h2 id="ban-heading" class="mb-3 text-2xl">Suspension</h2>
					{#if account.suspended}
						<p class="mb-3 text-sm break-words">
							Suspended {suspendedPeriod}. {account.suspensionReason}
						</p>
					{/if}
					{#if outOfReach}
						<p class="text-sm text-muted">Only full admins can decide this.</p>
					{:else if account.suspended}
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
			{/if}
		</div>

		{#if data.activity}<AccountNumbers statistics={data.activity.statistics} />{/if}

		{#if data.team && !isSelf}
			{#key account.id}
				<RolePanel
					accountId={account.id}
					name={account.name}
					role={data.team.role}
					permissions={data.team.permissions}
					suspended={account.suspended}
				/>
			{/key}
		{:else if data.team}
			<section class="panel mt-5" aria-labelledby="role-heading">
				<h2 id="role-heading" class="mb-3 text-2xl">Role</h2>
				<p class="text-sm text-muted">You are a full admin. Only another admin can change that.</p>
			</section>
		{/if}

		<section class="panel mt-5" aria-labelledby="profile-heading">
			<h2 id="profile-heading" class="mb-3 text-2xl">Profile</h2>
			<div class="grid items-start gap-5 lg:grid-cols-3">
				<div class="flex gap-3">
					<Avatar name={account.name} badge={data.profile.badge} class="size-20 text-4xl" />
					<p class="min-w-0 text-sm break-words whitespace-pre-line">
						{data.profile.bio || 'No bio.'}
					</p>
				</div>
				{#if showsProfileButtons}
					<ProfileModerationButtons targetId={account.id} />
					<form method="post" class="flex flex-col gap-3" {@attach enhance()}>
						<input type="hidden" name="targetId" value={account.id} />
						{#if data.profile.featuredOptOut}
							<p class="text-sm text-muted">The player does not want to be featured.</p>
						{/if}
						{#if data.profile.featuredHidden}
							<p class="text-sm">Kept off the featured players.</p>
							<Button type="submit" size="small" formaction="?/showFeatured">
								Allow featuring
							</Button>
						{:else}
							<Field label="Reason, mailed to the owner" name="note" maxlength={1000} />
							<Button type="submit" variant="secondary" size="small" formaction="?/hideFeatured">
								Hide from featured
							</Button>
						{/if}
					</form>
				{/if}
			</div>
		</section>

		<section class="panel mt-5" aria-labelledby="levels-heading">
			<h2 id="levels-heading" class="mb-3 text-2xl">Levels</h2>
			{#if data.bulkUploads}
				<form
					method="post"
					class="mb-4 flex flex-wrap items-center gap-3 text-sm"
					{@attach enhance()}
				>
					<input type="hidden" name="targetId" value={account.id} />
					{#if data.bulkUploads.allowed}
						<Button type="submit" variant="secondary" size="small" formaction="?/stopBulkUploads">
							Stop bulk uploads
						</Button>
						<p class="text-muted">Publishes without limits, also through the API.</p>
					{:else}
						<Button type="submit" variant="secondary" size="small" formaction="?/allowBulkUploads">
							Allow bulk uploads
						</Button>
						<p class="text-muted">Lifts the limits on uploads.</p>
					{/if}
				</form>
			{/if}
			<ul class="flex flex-col gap-2">
				{#each data.levels as level (level.id)}
					<AdminLevelRow {level} viewer={data.user} />
				{:else}
					<li class="text-muted">None.</li>
				{/each}
			</ul>
		</section>

		{@render models('Sabers', data.sabers)}
		{@render models('Shapes', data.shapes)}

		{#if data.activity}<AccountTimeline accountId={account.id} activity={data.activity} />{/if}
	</div>
</div>
