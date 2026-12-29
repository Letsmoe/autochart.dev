<!-- @component A level as a row of a song list. It links to the level's page. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { resolve } from '$app/paths';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import AiLabel from './AiLabel.svelte';
	import CoverArt from './CoverArt.svelte';
	import { difficultyLabel, formatDuration } from './formatting';

	interface Props {
		level: LevelCard;
		chosen?: boolean;
		/** Shown in place of the length and speed. */
		suggested?: { difficulty: string; stars: number };
		/** Under the title, instead of the artist. */
		byline?: string;
		onclick?: (event: MouseEvent) => void;
		/** For lists with few levels and much room. */
		large?: boolean;
		/** Between the title and the numbers; below the title on narrow screens. */
		children?: Snippet;
		class?: ClassValue;
	}

	let {
		level,
		chosen = false,
		suggested,
		byline,
		onclick,
		large = false,
		children,
		class: extraClass
	}: Props = $props();

	let densest = $derived(
		Math.max(...level.difficulties.map((difficulty) => difficulty.notesPerSecond))
	);
</script>

<a
	href={resolve(`levels/${level.id}`)}
	class={[
		'flex items-center gap-3 rounded-md pr-3 no-underline',
		children && 'max-md:flex-wrap',
		chosen ? 'lit' : 'hover:bg-hand-right/15',
		extraClass
	]}
	aria-current={chosen || undefined}
	{onclick}
>
	<CoverArt {level} class="shrink-0 rounded-md {large ? 'size-20' : 'size-14'}" />
	<span class="menu-text min-w-0 flex-1">
		<span class={['block truncate pt-1 pr-1.5', large ? 'text-3xl' : 'text-2xl']}>
			{level.title}
		</span>
		<span class="flex items-center gap-2 text-lg text-muted">
			<span class="truncate pr-1">{byline || level.songAuthorName || level.ownerName}</span>
			{#if level.aiGenerated}<AiLabel />{/if}
		</span>
	</span>
	{#if children}
		<span class="max-md:order-last max-md:w-full max-md:pb-2 max-md:pl-17">
			{@render children()}
		</span>
	{/if}
	{#if suggested}
		<span class="menu-text text-right text-xl tabular-nums" data-difficulty={suggested.difficulty}>
			<span class="block pt-1 text-(--level-color)">{difficultyLabel(suggested.difficulty)}</span>
			<span class="block text-base text-muted">{suggested.stars.toFixed(1)} stars</span>
		</span>
	{:else}
		<span class="menu-text text-right text-xl tabular-nums">
			<span class="block pt-1">{formatDuration(level.durationSeconds)}</span>
			<span class="block text-base text-muted">
				{densest.toFixed(1)}<span aria-hidden="true">/s</span>
				<span class="sr-only">notes per second</span>
			</span>
		</span>
	{/if}
</a>
