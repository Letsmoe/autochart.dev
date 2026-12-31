<!-- @component A friend: what they played last, and a way to write to them if they linked Discord. -->
<script lang="ts">
	import PersonRow, { type PersonAction } from '#lib/components/site/PersonRow.svelte';
	import type { DiscordAccount, FriendAction, FriendScore, Person } from '#lib/shared/friends.ts';
	import type { ProfileBadge } from '#lib/shared/profiles.ts';
	import DiscordButton from './DiscordButton.svelte';
	import FriendPlays from './FriendPlays.svelte';

	interface Props {
		friend: Person & { plays: FriendScore[] };
		badge: ProfileBadge | undefined;
		/** Missing if they linked none. */
		discord: DiscordAccount | undefined;
		onact: (person: Person, action: FriendAction) => void;
	}

	let { friend, badge, discord, onact }: Props = $props();

	const more: PersonAction[] = [
		{ action: 'remove', label: 'Remove' },
		{ action: 'block', label: 'Block' }
	];

	let below = $derived.by(() => {
		if (friend.plays.length === 0) return undefined;
		return plays;
	});
</script>

{#snippet message()}
	{#if discord}<DiscordButton account={discord} name={friend.name} />{/if}
{/snippet}

{#snippet plays()}
	<FriendPlays name={friend.name} plays={friend.plays} />
{/snippet}

<PersonRow person={friend} {badge} {more} {onact} beside={message} {below} />
