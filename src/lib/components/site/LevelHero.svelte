<!-- @component The top of a level's page: cover, names and what to do with it, in front of the blurred cover. -->
<script lang="ts">
	import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import type { Maker } from '#lib/shared/profiles.ts';
	import type { Person } from '#lib/shared/friends.ts';
	import AiLabel from './AiLabel.svelte';
	import CoverArt from './CoverArt.svelte';
	import MakerCard from './MakerCard.svelte';
	import { formatAge, songLineOf } from './formatting';

	interface Props {
		level: LevelCard & { publishedAt: string };
		maker: Maker;
		viewerId: string | undefined;
		/** Those who mapped it with the owner. */
		mappers?: Person[];
		/** Who made the shared stages the level uses. */
		stageMakers: { id: string; name: string }[];
		/** The buttons. */
		children: Snippet;
	}

	let { level, maker, viewerId, mappers = [], stageMakers, children }: Props = $props();

	let songLine = $derived(songLineOf(level));
</script>

<svelte:head>
	<title>{level.title} · AutoChart</title>
</svelte:head>

<header class="hero shrink-0 fit:py-4!">
	<CoverArt {level} class="backdrop aspect-auto!" />
	<a href={resolve('browse')} aria-label="Back" class="back">
		<CaretLeftIcon weight="bold" class="size-5" aria-hidden="true" />
	</a>
	<CoverArt
		{level}
		class="w-36 shrink-0 rounded-xl shadow-[0_20px_60px_-10px_rgb(0_0_0/0.8)] sm:w-52 fit:w-36"
	/>
	<div class="min-w-0 flex-1 basis-72">
		<h1 class="line-clamp-3 pr-2 text-5xl break-words sm:text-6xl fit:line-clamp-1 fit:text-5xl">
			{level.title}
		</h1>
		{#if songLine}
			<p class="menu-text mt-1 text-2xl text-white/80">{songLine}</p>
		{/if}
		<p class="mt-2 text-sm text-white/70">
			Published {formatAge(level.publishedAt)}
			{#each mappers as mapper, index (mapper.id)}
				{#if index === 0}
					· Mapped together with
				{:else}
					{index === mappers.length - 1 ? 'and' : ','}
				{/if}
				<a href={resolve(`users/${mapper.id}`)} class="font-semibold text-ink">{mapper.name}</a>
			{/each}
			{#if level.aiGenerated}<AiLabel class="ml-2 align-middle" />{/if}
		</p>
		{#if stageMakers.length > 0}
			<p class="mt-1 text-sm text-white/70">
				Stage by
				{#each stageMakers as maker, index (maker.id)}
					{#if index > 0},
					{/if}
					<a href={resolve(`users/${maker.id}`)} class="font-semibold text-ink">{maker.name}</a>
				{/each}
			</p>
		{/if}
		<div class="mt-5 flex flex-wrap items-center gap-3 max-sm:gap-2 fit:mt-3">
			{@render children()}
		</div>
	</div>
	<div class="maker"><MakerCard {maker} label="Mapped by" {viewerId} /></div>
</header>

<style>
	.hero {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1.75rem;
		overflow: hidden;
		border-radius: 1rem;
		background-color: rgb(7 14 30 / 0.75);
		padding: 1.75rem 1.75rem 1.75rem 4.5rem;
		box-shadow:
			inset 0 0 0 1px rgb(255 255 255 / 0.1),
			0 30px 80px -30px rgb(0 0 0 / 0.9);
	}

	/* The logo's colours along the lower edge */
	.hero::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: 3px;
		background: linear-gradient(90deg, #ff2d8e, #1fd0ff);
	}

	/* In front of the backdrop, also what other components bring */
	.hero > :global(*) {
		position: relative;
	}

	.hero > :global(.backdrop) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		filter: blur(38px) saturate(1.5) brightness(0.55);
		opacity: 0.75;
		transform: scale(1.3);
	}

	.hero > .back {
		position: absolute;
		top: 1.25rem;
		left: 1.1rem;
		display: grid;
		width: 2.4rem;
		height: 2.4rem;
		place-items: center;
		border-radius: 999px;
		background-color: rgb(255 255 255 / 0.12);
		transition: background-color 0.15s;
	}

	.hero > .back:hover {
		background-color: rgb(255 255 255 / 0.28);
	}

	.maker {
		flex: 1 1 18rem;
		border-radius: 0.75rem;
		background-color: rgb(255 255 255 / 0.08);
		padding: 0.9rem;
	}

	/* Beside the names, which need the room more */
	@media (min-width: 64rem) {
		.maker {
			flex: 0 1 22rem;
		}
	}

	@media (max-width: 40rem) {
		.hero {
			padding: 4.25rem 1.25rem 1.5rem;
		}
	}
</style>
