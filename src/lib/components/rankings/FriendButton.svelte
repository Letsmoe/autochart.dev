<!-- @component Asking another player to be friends, and what follows from it. -->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';
	import { send } from '#lib/components/site/siteRequest.ts';
	import type { FriendAction, Relation } from '#lib/shared/friends.ts';

	interface Props {
		playerId: string;
		playerName: string;
		relation: Relation;
	}

	let { playerId, playerName, relation }: Props = $props();

	/** Goes back to what the page says when that changes. */
	let shown = $derived(relation);
	let isSending = $state(false);

	const actions: Record<Relation, [FriendAction, string][]> = {
		none: [
			['request', 'Add friend'],
			['block', 'Block']
		],
		sent: [['cancel', 'Take request back']],
		received: [
			['accept', 'Accept as friend'],
			['refuse', 'Refuse'],
			['block', 'Block']
		],
		friends: [
			['remove', 'Remove friend'],
			['block', 'Block']
		],
		blocked: [['unblock', 'Unblock']]
	};

	async function act(action: FriendAction) {
		isSending = true;
		const response = await send('POST', `/api/friends/${playerId}`, { action });
		isSending = false;
		if (!response) return;
		shown = ((await response.json()) as { relation: Relation }).relation;
	}
</script>

<div role="group" aria-label="Friendship with {playerName}" class="flex flex-wrap gap-2">
	{#each actions[shown] as [action, label], index (action)}
		<Button
			size="small"
			variant={index === 0 ? 'secondary' : 'ghost'}
			disabled={isSending}
			onclick={() => act(action)}
		>
			{label}
		</Button>
	{/each}
</div>
