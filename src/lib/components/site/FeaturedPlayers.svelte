<!-- @component The players of the week, side by side. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { FeaturedPlayer } from '#lib/shared/profiles.ts';
	import Avatar from './Avatar.svelte';

	let { players }: { players: FeaturedPlayer[] } = $props();
</script>

<section class="panel px-3! pt-2! pb-2!" aria-labelledby="featured-heading">
	<h2 id="featured-heading" class="px-1 text-xl">Featured players</h2>
	<ul class="flex flex-wrap justify-around gap-1">
		{#each players as player (player.id)}
			<li class="min-w-32 flex-1">
				<a
					href={resolve(`users/${player.id}`)}
					class="glow flex items-center justify-center gap-2 rounded-lg p-1 no-underline hover:bg-hand-right/15"
				>
					<Avatar name={player.name} badge={player} class="size-10 text-xl" />
					<span class="menu-text line-clamp-2 min-w-0 pt-0.5 pr-1 leading-tight break-words">
						{player.name}
					</span>
				</a>
			</li>
		{/each}
	</ul>
</section>
