<!-- @component Friends, open requests, people to get to know, and blocked players. -->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { send } from '#lib/components/site/siteRequest.ts';
	import { Button } from '#lib/components/ui/index.ts';
	import type { FriendAction, Person } from '#lib/shared/friends.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	async function act(person: Person, action: FriendAction) {
		const response = await send('POST', `/api/friends/${person.id}`, { action });
		if (response) await invalidateAll();
	}
</script>

{#snippet personRow(person: Person, actions: [FriendAction, string][], note = '')}
	<li class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5">
		<span class="min-w-0">
			<a href={resolve(`users/${person.id}`)} class="block truncate no-underline">{person.name}</a>
			{#if note}<span class="block text-sm text-muted">{note}</span>{/if}
		</span>
		<span class="flex gap-1">
			{#each actions as [action, label], index (action)}
				<Button
					size="small"
					variant={index === 0 ? 'secondary' : 'ghost'}
					aria-label="{label}: {person.name}"
					onclick={() => act(person, action)}
				>
					{label}
				</Button>
			{/each}
		</span>
	</li>
{/snippet}

<PageTitle title="Friends" back={`/users/${data.user?.id}`} />
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:42%] [--lean:8deg] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="scroll-box flex flex-col gap-5">
		{#if data.lists.received.length > 0}
			<section class="panel" aria-labelledby="received-heading">
				<h2 id="received-heading" class="mb-2 text-2xl">Want to be your friend</h2>
				<ul>
					{#each data.lists.received as person (person.id)}
						{@render personRow(person, [
							['accept', 'Accept'],
							['refuse', 'Refuse'],
							['block', 'Block']
						])}
					{/each}
				</ul>
			</section>
		{/if}
		<section class="panel" aria-labelledby="friends-heading">
			<h2 id="friends-heading" class="mb-2 text-2xl">Your friends</h2>
			<ul>
				{#each data.lists.friends as person (person.id)}
					{@render personRow(person, [['remove', 'Remove']])}
				{:else}
					<li class="text-muted">Nobody yet. Add players from their profile.</li>
				{/each}
			</ul>
			{#if data.lists.friends.length > 0}
				<Button variant="ghost" size="small" href="/rankings?scope=friends" class="mt-3">
					Rankings among friends
				</Button>
			{/if}
		</section>
	</div>

	<div class="lean-right scroll-box flex flex-col gap-5">
		<section class="panel" aria-labelledby="suggested-heading">
			<h2 id="suggested-heading" class="mb-2 text-2xl">You may get along with</h2>
			<ul>
				{#each data.suggested as person (person.id)}
					{@render personRow(person, [['request', 'Add']], person.reason)}
				{:else}
					<li class="text-sm text-muted">Nobody yet. Rate and play some levels.</li>
				{/each}
			</ul>
			<p class="mt-3 text-sm">
				<a href={resolve('settings/rankings')} class="text-link">Do not suggest me to others</a>
			</p>
		</section>
		{#if data.lists.sent.length > 0}
			<section class="panel" aria-labelledby="sent-heading">
				<h2 id="sent-heading" class="mb-2 text-2xl">You have asked</h2>
				<ul>
					{#each data.lists.sent as person (person.id)}
						{@render personRow(person, [['cancel', 'Take back']])}
					{/each}
				</ul>
			</section>
		{/if}
		{#if data.lists.blocked.length > 0}
			<section class="panel" aria-labelledby="blocked-heading">
				<h2 id="blocked-heading" class="mb-2 text-2xl">Blocked</h2>
				<ul>
					{#each data.lists.blocked as person (person.id)}
						{@render personRow(person, [['unblock', 'Unblock']])}
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>
