<!-- @component Rating a level up or down. The numbers change at once and go back if the server refuses. -->
<script lang="ts">
	import ThumbsDownIcon from 'phosphor-svelte/lib/ThumbsDownIcon';
	import ThumbsUpIcon from 'phosphor-svelte/lib/ThumbsUpIcon';
	import { showToast } from '#lib/components/ui/index.ts';
	import type { Rating } from '#lib/shared/catalogue.ts';
	import { inviteToJoin, send } from './siteRequest';

	interface Props {
		levelId: string;
		upCount: number;
		downCount: number;
		ownRating: Rating;
		signedIn: boolean;
		isOwner: boolean;
	}

	let { levelId, upCount, downCount, ownRating, signedIn, isOwner }: Props = $props();

	/** What was pressed here since the page loaded its numbers. */
	let pressed = $state<Rating>();
	let sending = $state(false);

	let shownRating = $derived.by(() => {
		if (pressed === undefined) return ownRating;
		return pressed;
	});
	let shownUps = $derived(upCount - Number(ownRating === 1) + Number(shownRating === 1));
	let shownDowns = $derived(downCount - Number(ownRating === -1) + Number(shownRating === -1));

	/** Pressing the current rating again takes it back. */
	async function rate(rating: 1 | -1): Promise<void> {
		if (!signedIn) {
			inviteToJoin('Join to rate levels.');
			return;
		}
		if (isOwner) {
			showToast('You cannot rate your own level.');
			return;
		}
		if (sending) return;
		const before = shownRating;
		pressed = rating;
		if (before === rating) pressed = 0;
		sending = true;
		const response = await send('PUT', `/api/levels/${levelId}/rating`, { rating: pressed });
		if (!response) pressed = before;
		sending = false;
	}
</script>

<div role="group" aria-label="Rating" class="flex">
	<button
		type="button"
		class="rating up glow press rounded-l-md"
		aria-pressed={shownRating === 1}
		aria-label="Rate up, {shownUps} so far"
		onclick={() => rate(1)}
	>
		<ThumbsUpIcon weight="bold" class="size-5" aria-hidden="true" />
		<span aria-hidden="true">{shownUps}</span>
	</button>
	<button
		type="button"
		class="rating down glow glow-pink press rounded-r-md"
		aria-pressed={shownRating === -1}
		aria-label="Rate down, {shownDowns} so far"
		onclick={() => rate(-1)}
	>
		<ThumbsDownIcon weight="bold" class="size-5" aria-hidden="true" />
		<span aria-hidden="true">{shownDowns}</span>
	</button>
</div>

<style>
	.rating {
		display: flex;
		min-height: 2.75rem;
		cursor: pointer;
		align-items: center;
		gap: 0.5rem;
		background-color: rgb(255 255 255 / 0.07);
		padding: 0 1rem;
		color: var(--color-muted);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.rating + .rating {
		border-left: 1px solid rgb(255 255 255 / 0.1);
	}

	.up {
		--chosen: var(--color-hand-right);
	}

	.down {
		--chosen: var(--color-hand-left);
	}

	.rating:hover {
		background-color: rgb(255 255 255 / 0.13);
		color: var(--color-ink);
	}

	.rating[aria-pressed='true'] {
		background-color: color-mix(in srgb, var(--chosen) 28%, transparent);
		color: var(--chosen);
	}
</style>
