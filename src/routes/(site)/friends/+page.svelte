<!--
	@component Friends with what they played last and a way to write to them, open requests above them, and beside
	them people to find and get to know.
-->
<script lang="ts">
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import DiscordPanel from '#lib/components/friends/DiscordPanel.svelte';
	import FriendRow from '#lib/components/friends/FriendRow.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import PersonRow, { type PersonAction } from '#lib/components/site/PersonRow.svelte';
	import { send } from '#lib/components/site/siteRequest.ts';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import type { FriendAction, Person, Relation } from '#lib/shared/friends.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const block: PersonAction = { action: 'block', label: 'Block' };
	/** What can be done about somebody who was searched for. */
	const nextSteps: Partial<Record<Relation, PersonAction>> = {
		none: { action: 'request', label: 'Add' },
		received: { action: 'accept', label: 'Accept' }
	};
	const standings: Partial<Record<Relation, string>> = {
		sent: 'Not answered yet',
		friends: 'Your friend'
	};

	async function act(person: Person, action: FriendAction) {
		const response = await send('POST', `/api/friends/${person.id}`, { action });
		if (response) await invalidateAll();
	}
</script>

{#snippet row(person: Person, main?: PersonAction, more: PersonAction[] = [], note = '')}
	<PersonRow {person} badge={data.badges.get(person.id)} {note} {main} {more} onact={act} />
{/snippet}

<PageTitle title="Friends" back={`/users/${data.user?.id}`} />
{#if data.discord.outcome === 'failed'}
	<div class="mb-4">
		<Notice kind="error">Discord could not be linked. Please try again.</Notice>
	</div>
{/if}
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:42%] [--lean:8deg] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="scroll-box flex flex-col gap-5">
		{#if data.lists.received.length > 0}
			<section class="panel requests p-3!" aria-labelledby="received-heading">
				<h2 id="received-heading" class="mb-1 px-2 text-2xl">Want to be your friend</h2>
				<ul>
					{#each data.lists.received as person (person.id)}
						{@render row(person, { action: 'accept', label: 'Accept' }, [
							{ action: 'refuse', label: 'Refuse' },
							block
						])}
					{/each}
				</ul>
			</section>
		{/if}
		<section class="panel p-3!" aria-labelledby="friends-heading">
			<div class="mb-2 flex items-baseline justify-between gap-3 px-2">
				<h2 id="friends-heading" class="text-2xl">Your friends</h2>
				{#if data.friends.length > 0}
					<a href="{resolve('rankings')}?scope=friends" class="text-link text-sm">Rankings</a>
				{/if}
			</div>
			<ul
				class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.5rem),1fr))] items-start gap-3"
			>
				{#each data.friends as friend (friend.id)}
					<FriendRow
						{friend}
						badge={data.badges.get(friend.id)}
						discord={data.discord.accounts[friend.id]}
						onact={act}
					/>
				{:else}
					<li class="col-span-full px-2 py-1 text-muted">Nobody yet. Find players by name.</li>
				{/each}
				{#each data.lists.sent as person (person.id)}
					{@render row(
						person,
						undefined,
						[{ action: 'cancel', label: 'Take request back' }],
						'Not answered yet'
					)}
				{/each}
			</ul>
		</section>
		{#if data.lists.blocked.length > 0}
			<section class="panel px-5! py-3!" aria-label="Blocked">
				<details>
					<summary class="cursor-pointer text-sm font-semibold text-muted">
						Blocked ({data.lists.blocked.length})
					</summary>
					<ul class="mt-2">
						{#each data.lists.blocked as person (person.id)}
							{@render row(person, { action: 'unblock', label: 'Unblock' })}
						{/each}
					</ul>
				</details>
			</section>
		{/if}
	</div>

	<div class="lean-right scroll-box flex min-w-0 flex-col gap-5">
		{#if data.offersDiscord || data.discord.ownAccount}
			<DiscordPanel account={data.discord.ownAccount} />
		{/if}
		<section class="panel flex flex-col gap-2 p-3!" aria-label="Find players">
			<form
				method="get"
				action="/friends"
				role="search"
				class="flex items-end gap-2 px-2"
				data-sveltekit-keepfocus
				data-sveltekit-noscroll
			>
				<Field
					label="Find players"
					name="find"
					type="search"
					placeholder="Name"
					maxlength={40}
					value={data.search}
					class="min-w-0 flex-1"
				/>
				<Button type="submit" title="Search">
					<MagnifyingGlassIcon weight="bold" class="size-6" aria-hidden="true" />
					<span class="sr-only">Search</span>
				</Button>
			</form>
			{#if data.search}
				<ul>
					{#each data.found as person (person.id)}
						{@render row(person, nextSteps[person.relation], [], standings[person.relation])}
					{:else}
						<li class="px-2 text-sm text-muted">Nobody in the rankings has this name.</li>
					{/each}
				</ul>
			{/if}
		</section>
		<section class="panel p-3!" aria-labelledby="suggested-heading">
			<h2 id="suggested-heading" class="mb-1 px-2 text-2xl">You may get along with</h2>
			<ul>
				{#each data.suggested as person (person.id)}
					{@render row(person, { action: 'request', label: 'Add' }, [], person.reason)}
				{:else}
					<li class="px-2 text-muted">Nobody yet. Rate and play some levels.</li>
				{/each}
			</ul>
			<p class="mt-3 px-2 text-sm">
				<a href={resolve('settings/rankings')} class="text-link">Do not suggest me to others</a>
			</p>
		</section>
	</div>
</div>

<style>
	.requests {
		box-shadow:
			inset 3px 0 0 var(--color-hand-right),
			0 0 30px -18px var(--neon-cyan);
	}
</style>
