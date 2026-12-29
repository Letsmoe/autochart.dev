<!--
	@component The badges on a profile. Others see the earned ones; their owner also sees what is left to earn,
	and can hide them from others.
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { badgeIds, badges, type BadgeId } from '#lib/shared/badges.ts';
	import BadgeArt from './BadgeArt.svelte';

	interface Props {
		shelf: { earned: BadgeId[]; isHidden: boolean };
		isOwn: boolean;
	}

	let { shelf, isOwn }: Props = $props();

	let shown = $derived.by(() => {
		if (isOwn) {
			return badgeIds;
		}
		return shelf.earned;
	});

	function stateOf(badge: BadgeId): string {
		if (shelf.earned.includes(badge)) {
			return 'earned';
		}
		return 'not earned yet';
	}
</script>

<section class="panel flex flex-col gap-3 px-4! py-3!" aria-label="Badges">
	<div class="flex items-center justify-between gap-3">
		<h2 class="text-2xl">Badges</h2>
		{#if isOwn}
			<form method="post" action="?/showBadges" {@attach enhance()}>
				<input type="hidden" name="isShown" value={shelf.isHidden ? 'yes' : 'no'} />
				<button type="submit" class="text-link cursor-pointer text-sm">
					{shelf.isHidden ? 'Show to others' : 'Hide from others'}
				</button>
			</form>
		{/if}
	</div>
	{#if isOwn && shelf.isHidden}
		<p class="text-sm text-muted">Only you see these.</p>
	{/if}
	<ul class="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-2 gap-y-3">
		{#each shown as badge (badge)}
			{const isEarned = $derived(shelf.earned.includes(badge))}
			<li
				class="flex flex-col items-center gap-1 text-center"
				title={badges[badge].description}
				aria-label="{badges[badge].name}, {stateOf(badge)}: {badges[badge].description}"
			>
				<BadgeArt
					{badge}
					{isEarned}
					class="size-12 transition-transform duration-200 hover:scale-115"
				/>
				<span class={['menu-text text-base leading-none', !isEarned && 'text-muted']}>
					{badges[badge].name}
				</span>
			</li>
		{/each}
	</ul>
</section>
