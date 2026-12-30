<!-- @component The place of a level's 3D preview: its cover with a play button until the preview is asked for. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import { track } from '#lib/analytics/analytics.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import type { ClipRights } from '#lib/shared/clips/clipRights.ts';
	import type { GhostPlay, WatchedPlay } from '#lib/shared/rankings/boards.ts';
	import { sliceable } from '#lib/slicing/sliceable.ts';
	import CoverArt from './CoverArt.svelte';

	interface Props {
		level: Pick<LevelCard, 'id' | 'coverAddress'>;
		/** The address of its zip, if it is not the version that is online. */
		source?: string;
		difficulty: string | undefined;
		/** Its shape; the preview fills it. */
		class?: string;
		/** A play to watch, which opens the preview. */
		watched?: WatchedPlay;
		/** Another play to show with the watched one. */
		ghost?: GhostPlay;
		/** Called when the play button opens the preview. */
		onshow?: () => void;
		onunwatch?: () => void;
		/** Set where clips of the watched plays may be made. */
		clip?: ClipRights;
		/** Whether to go on to the clip of the watched play by itself. */
		opensClip?: boolean;
	}

	let {
		level,
		source,
		difficulty,
		class: shapeClass = 'aspect-video',
		watched,
		ghost,
		onshow,
		onunwatch,
		clip,
		opensClip = false
	}: Props = $props();

	let slot: HTMLElement;

	// Loaded on demand: three.js and the level are large, and most visits do not need them
	let preview = $state<Promise<typeof import('#lib/preview/LevelPreview.svelte')>>();

	function show(): void {
		preview = import('#lib/preview/LevelPreview.svelte');
		track('level preview opened');
	}

	function open(): void {
		show();
		onshow?.();
	}

	$effect(() => {
		if (watched === undefined) return;
		if (untrack(() => preview) === undefined) show();
		slot.scrollIntoView({ block: 'nearest' });
	});
</script>

<div bind:this={slot} class={['relative overflow-hidden rounded-xl bg-night', shapeClass]}>
	{#if preview}
		{#await preview}
			<p class="grid size-full place-items-center text-muted" role="status">Loading the preview…</p>
		{:then module}
			{#key level.id}
				<module.default
					source={source || `/api/levels/${level.id}/archive`}
					{difficulty}
					{watched}
					{ghost}
					{onunwatch}
					clip={clip && { levelId: level.id, rights: clip, opensAtOnce: opensClip }}
				/>
			{/key}
		{:catch}
			<p class="grid size-full place-items-center text-muted">The preview could not be loaded.</p>
		{/await}
	{:else}
		<CoverArt
			{level}
			class="absolute inset-0 aspect-auto! size-full scale-125 opacity-60 blur-2xl"
		/>
		<div class="relative grid size-full place-items-center">
			<button
				type="button"
				aria-label="Show preview"
				class="play glow press-inside grid cursor-pointer"
				onclick={open}
				{@attach sliceable('right')}
			>
				<span data-face class="note note-blue grid size-full place-items-center">
					<PlayIcon weight="fill" class="size-1/2 text-white" aria-hidden="true" />
				</span>
			</button>
		</div>
	{/if}
</div>

<style>
	.play {
		--note-radius: 1.1rem;
		--note-edge: 0.35rem;
		--cut-gap: 6px;
		border-radius: var(--note-radius);
		width: clamp(4.5rem, 14%, 7rem);
		aspect-ratio: 1;
	}
</style>
