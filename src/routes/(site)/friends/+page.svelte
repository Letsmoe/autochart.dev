<!-- @component Friends, with open requests above them, and people to get to know beside them. -->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import PersonRow, { type PersonAction } from '#lib/components/site/PersonRow.svelte';
	import { send } from '#lib/components/site/siteRequest.ts';
	import type { FriendAction, Person } from '#lib/shared/friends.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const block: PersonAction = { action: 'block', label: 'Block' };

	async function act(person: Person, action: FriendAction) {
		const response = await send('POST', `/api/friends/${person.id}`, { action });
		if (response) await invalidateAll();
	}
</script>

{#snippet row(person: Person, main?: PersonAction, more: PersonAction[] = [], note = '')}
	<PersonRow {person} badge={data.badges.get(person.id)} {note} {main} {more} onact={act} />
{/snippet}

<PageTitle title="Friends" back={`/users/${data.user?.id}`} />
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
			<div class="mb-1 flex items-baseline justify-between gap-3 px-2">
				<h2 id="friends-heading" class="text-2xl">Your friends</h2>
				{#if data.lists.friends.length > 0}
					<a href="{resolve('rankings')}?scope=friends" class="text-link text-sm">Rankings</a>
				{/if}
			</div>
			<ul class="grid gap-x-3 sm:grid-cols-2">
				{#each data.lists.friends as person (person.id)}
					{@render row(person, undefined, [{ action: 'remove', label: 'Remove' }, block])}
				{:else}
					<li class="col-span-full px-2 py-1 text-muted">
						Nobody yet. Add players from their profile.
					</li>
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

	<section class="lean-right panel scroll-box p-3!" aria-labelledby="suggested-heading">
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

<style>
	.requests {
		box-shadow:
			inset 3px 0 0 var(--color-hand-right),
			0 0 30px -18px var(--neon-cyan);
	}
</style>
