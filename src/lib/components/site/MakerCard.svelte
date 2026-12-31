<!--
	@component Who made something: their picture, name and bio, with a button to follow them. It has no container of
	its own, so that it fits into a panel as well as into the top of a level's page.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { followerLabel, levelLabel, type FollowState } from '#lib/shared/following.ts';
	import { profileShades } from '#lib/shared/profileColors.ts';
	import type { Maker } from '#lib/shared/profiles.ts';
	import Avatar from './Avatar.svelte';
	import FollowButton from './FollowButton.svelte';

	interface Props {
		maker: Maker;
		/** What they did, in front of the name. */
		label?: string;
		/** The visitor's own id; nobody follows themselves. */
		viewerId: string | undefined;
	}

	let { maker, label = 'Made by', viewerId }: Props = $props();

	/** Goes back to what the page says when that changes. */
	let followerCount = $derived(maker.followerCount);
	let accent = $derived(profileShades(maker.badge.color).accent);
	let numbers = $derived.by(() => {
		const parts: string[] = [];
		if (followerCount > 0) parts.push(followerLabel(followerCount));
		if (maker.levelCount > 0) parts.push(levelLabel(maker.levelCount));
		return parts.join(' · ');
	});

	function showFollow(state: FollowState): void {
		followerCount = state.followerCount;
	}
</script>

<div class="flex min-w-0 flex-col gap-2.5" data-testid="maker">
	<div class="flex items-center gap-3">
		<a
			href={resolve(`users/${maker.id}`)}
			class="group flex min-w-0 flex-1 items-center gap-3 rounded-lg no-underline"
			style:--accent={accent}
		>
			<Avatar
				name={maker.name}
				badge={maker.badge}
				class="size-16 text-3xl ring-(--accent) transition-shadow duration-200 group-hover:ring-2"
			/>
			<span class="menu-text min-w-0 flex-1 leading-tight">
				<span class="block text-base text-muted">{label}</span>
				<span class="line-clamp-2 pr-1 text-2xl break-words text-(--accent)">
					{maker.name}
				</span>
				{#if numbers}
					<span class="block text-base text-muted">{numbers}</span>
				{/if}
			</span>
		</a>
		{#if maker.id !== viewerId}
			<FollowButton
				mapperId={maker.id}
				mapperName={maker.name}
				isFollowed={maker.isFollowed}
				signedIn={viewerId !== undefined}
				onchange={showFollow}
			/>
		{/if}
	</div>
	{#if maker.bio}
		<p class="line-clamp-4 text-sm break-words whitespace-pre-line fit:line-clamp-3">{maker.bio}</p>
	{/if}
</div>
