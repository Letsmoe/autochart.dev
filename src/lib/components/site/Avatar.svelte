<!--
	@component A person's picture, or their initials on their profile's colour. It only decorates the name that
	stands next to it.
-->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import { emptyBadge, type ProfileBadge } from '#lib/shared/profiles.ts';
	import { inkOn } from '#lib/shared/profileColors.ts';

	interface Props {
		name: string;
		badge?: ProfileBadge;
		/** Its size, and that of the initials' letters. */
		class?: ClassValue;
	}

	let { name, badge = emptyBadge, class: extraClass }: Props = $props();

	let initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((word) => [...word][0].toUpperCase())
			.join('')
	);
	/** Without a chosen colour the logo's two, see `.initials`. */
	let colors = $derived.by(() => {
		if (!badge.color) return undefined;
		return `background: ${badge.color}; color: ${inkOn(badge.color)}`;
	});
</script>

<span
	class={['inline-grid aspect-square shrink-0 overflow-hidden rounded-[22%]', extraClass]}
	aria-hidden="true"
>
	{#if badge.pictureAddress}
		<img src={badge.pictureAddress} alt="" class="size-full object-cover" decoding="async" />
	{:else}
		<span class="initials menu-text grid size-full place-items-center pt-[0.1em]" style={colors}>
			{initials}
		</span>
	{/if}
</span>

<style>
	.initials {
		background: linear-gradient(135deg, #ff2d8e, #1fb0ff);
		color: white;
		line-height: 1;
	}
</style>
