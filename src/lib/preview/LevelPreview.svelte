<!--
	@component A level in 3D, played with its song.

	It fills its parent. The controls lie over the picture and fade away while it plays and nobody moves the pointer.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import ShareClip from '#lib/clips/ShareClip.svelte';
	import { Select } from '#lib/components/ui/index.ts';
	import { LevelError, readLevel, type Level } from '#lib/level/index.ts';
	import { restRoom } from '#lib/menu/roomRest.svelte.ts';
	import type { ClipRights } from '#lib/shared/clips/clipRights.ts';
	import type { GhostPlay, WatchedPlay } from '#lib/shared/rankings/boards.ts';
	import type { Frame, Recording } from '#lib/shared/rankings/recording.ts';
	import { framesOver } from './ghostFrames';
	import { chosenDifficulty, labelOf, previewContent, songOf, timeText } from './levelChoice';
	import { loadRecording } from './loadRecording';
	import { Playback } from './playback.svelte';
	import PlayerButton from './PlayerButton.svelte';
	import PreviewCanvas from './PreviewCanvas.svelte';
	import ReplayBar from './ReplayBar.svelte';
	import type { CameraMode, Quality } from './scene';
	import SeekBar from './SeekBar.svelte';
	import { stageInfo } from './stages/catalog';
	import { tempoOf, timedNotes } from './timeline';
	import {
		cameraOptions,
		qualityOptions,
		replayCameraOptions,
		speedOptions,
		storedQuality,
		storeQuality
	} from './viewOptions';

	interface Props {
		/** The level, or the address of its zip. */
		source: Level | string;
		/** A name, or characteristic and name as of `keyOf`. The hardest one if it is left out. */
		difficulty?: string;
		/** A play of this difficulty to watch. */
		watched?: WatchedPlay;
		/** Another play of it to show with the watched one. */
		ghost?: GhostPlay;
		onunwatch?: () => void;
		/** Set where clips of the watched plays may be made. */
		clip?: { levelId: string; rights: ClipRights; opensAtOnce?: boolean };
	}

	let { source, difficulty, watched, ghost, onunwatch, clip }: Props = $props();

	const idleMilliseconds = 2200;
	const playback = new Playback();

	let player: HTMLElement;
	let level = $state.raw<Level>();
	let message = $state('');
	let cameraMode = $state('player');
	let quality = $state('medium');
	let speed = $state('1');
	let settingsOpen = $state(false);
	let isFullscreen = $state(false);
	let isIdle = $state(false);
	let idleTimer = 0;
	let recording = $state.raw<Recording>();
	let ghostFrames = $state.raw<Frame[]>();
	let replayMessage = $state('');
	let shownCameras = $derived.by(() => {
		if (recording === undefined) return cameraOptions;
		return replayCameraOptions;
	});

	let content = $derived.by(() => {
		if (level === undefined) return undefined;
		return previewContent(level, chosenDifficulty(level, difficulty));
	});
	let song = $derived.by(() => {
		if (level === undefined) return undefined;
		return songOf(level);
	});
	let noteSeconds = $derived.by(() => {
		if (content === undefined) return [];
		const { beatmap, beatsPerMinute } = content;
		const tempo = tempoOf(beatsPerMinute, beatmap.bpmEvents);
		return timedNotes(beatmap.notes, tempo).map((note) => note.seconds);
	});
	let stageName = $derived(stageInfo(content?.environmentName || '').displayName);
	let controlsHidden = $derived(isIdle && playback.playing && !settingsOpen);

	function messageOf(failure: unknown): string {
		if (failure instanceof LevelError) return failure.message;
		return 'The level could not be loaded.';
	}

	async function loadedLevel(address: string, signal: AbortSignal): Promise<Level> {
		const response = await fetch(address, { signal });
		if (!response.ok) throw new Error(`The level answered with ${response.status}.`);
		return readLevel(new Uint8Array(await response.arrayBuffer()));
	}

	async function load(from: Level | string, signal: AbortSignal): Promise<void> {
		let next = from;
		if (typeof next === 'string') next = await loadedLevel(next, signal);
		if (signal.aborted) return;
		const song = songOf(next);
		if (song === undefined) throw new LevelError('This level comes without its song.');
		level = next;
		playback.load(song);
		await playback.autoplay();
	}

	async function watch(play: WatchedPlay, signal: AbortSignal): Promise<void> {
		const address = play.recordingAddress || `/api/plays/${play.playId}/replay`;
		const loaded = await loadRecording(address, signal);
		if (signal.aborted) return;
		recording = loaded;
		playback.seek(0);
		// Without the level there is no song yet, and it starts by itself
		if (level !== undefined) await playback.autoplay();
	}

	async function loadGhost(play: GhostPlay, signal: AbortSignal): Promise<void> {
		const { frames } = await loadRecording(play.recordingAddress, signal);
		if (!signal.aborted) ghostFrames = framesOver(frames, play.alignment);
	}

	function endReplay(): void {
		recording = undefined;
		replayMessage = '';
		if (cameraMode === 'eyes') cameraMode = 'player';
	}

	function wake(): void {
		isIdle = false;
		clearTimeout(idleTimer);
		idleTimer = window.setTimeout(() => (isIdle = true), idleMilliseconds);
	}

	function toggleFullscreen(): void {
		if (isFullscreen) {
			void document.exitFullscreen();
			return;
		}
		void player.requestFullscreen();
	}

	function handleKey(event: KeyboardEvent): void {
		wake();
		if (event.key === 'Escape') settingsOpen = false;
	}

	onMount(() => {
		quality = storedQuality();
		return () => {
			clearTimeout(idleTimer);
			playback.clear();
		};
	});

	$effect(() => {
		const abort = new AbortController();
		load(source, abort.signal).catch((failure: unknown) => {
			if (!abort.signal.aborted) message = messageOf(failure);
		});
		return () => abort.abort();
	});

	$effect(() => {
		if (watched === undefined) return;
		const abort = new AbortController();
		watch(watched, abort.signal).catch(() => {
			if (!abort.signal.aborted) replayMessage = 'This replay could not be loaded.';
		});
		return () => {
			abort.abort();
			untrack(endReplay);
		};
	});

	$effect(() => {
		if (ghost === undefined) return;
		const abort = new AbortController();
		loadGhost(ghost, abort.signal).catch(() => {
			if (!abort.signal.aborted) replayMessage = 'The other play could not be loaded.';
		});
		return () => {
			abort.abort();
			ghostFrames = undefined;
		};
	});

	$effect(() => {
		if (playback.playing) return restRoom();
	});
</script>

<svelte:document
	onfullscreenchange={() => (isFullscreen = document.fullscreenElement === player)}
/>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (only watches whether somebody is there) -->
<section
	bind:this={player}
	class={['relative size-full overflow-hidden bg-night', controlsHidden && 'cursor-none']}
	aria-label="Level preview"
	onpointermove={wake}
	onkeydown={handleKey}
>
	{#if content !== undefined}
		<PreviewCanvas
			{content}
			{song}
			seconds={playback.seconds}
			playing={playback.playing}
			cameraMode={cameraMode as CameraMode}
			quality={quality as Quality}
			{recording}
			ghost={ghostFrames}
		/>
		{#if cameraMode !== 'free'}
			<!-- The picture as one large play button for the pointer; the keyboard has the small one -->
			<button
				type="button"
				class="absolute inset-0 cursor-[inherit]"
				tabindex="-1"
				aria-hidden="true"
				onclick={() => {
					settingsOpen = false;
					playback.toggle();
				}}
			></button>
		{/if}
		{#if watched !== undefined}
			<ReplayBar
				playerName={watched.playerName}
				{recording}
				seconds={playback.seconds}
				message={replayMessage}
				onclose={() => onunwatch?.()}
			>
				{#if clip && recording && song && level}
					<ShareClip
						{...clip}
						{content}
						{song}
						{recording}
						place={watched}
						difficulty={labelOf(chosenDifficulty(level, difficulty))}
						onopen={() => playback.pause()}
					/>
				{/if}
			</ReplayBar>
		{/if}
		<div class={['controls', controlsHidden && 'hidden-controls']}>
			<SeekBar
				seconds={playback.seconds}
				durationSeconds={playback.durationSeconds}
				{noteSeconds}
				onseek={(seconds: number) => playback.seek(seconds)}
			/>
			<div class="mt-1.5 flex items-center gap-1">
				{#if playback.playing}
					<PlayerButton icon="pause" label="Pause" onclick={() => playback.toggle()} />
				{:else}
					<PlayerButton icon="play" label="Play" onclick={() => playback.toggle()} />
				{/if}
				<p class="ml-1 text-sm tabular-nums">
					{timeText(playback.seconds)}
					<span class="text-white/60">/ {timeText(playback.durationSeconds)}</span>
				</p>
				<p class="menu-text ml-auto truncate px-2 pt-0.5 text-lg text-white/70">{stageName}</p>
				<PlayerButton
					icon="settings"
					label="View settings"
					aria-expanded={settingsOpen}
					onclick={() => (settingsOpen = !settingsOpen)}
				/>
				<PlayerButton
					icon={isFullscreen ? 'shrink' : 'enlarge'}
					label={isFullscreen ? 'Leave full screen' : 'Full screen'}
					onclick={toggleFullscreen}
				/>
			</div>
		</div>
		{#if settingsOpen}
			<div class="settings">
				<Select
					label="Speed"
					compact
					options={speedOptions}
					bind:value={speed}
					onchange={() => playback.setSpeed(Number(speed))}
				/>
				<Select label="Camera" compact options={shownCameras} bind:value={cameraMode} />
				<Select
					label="Quality"
					compact
					options={qualityOptions}
					bind:value={quality}
					onchange={() => storeQuality(quality)}
				/>
				{#if cameraMode === 'free'}
					<p class="text-xs text-white/70">Drag to turn, scroll to zoom, double-click to return.</p>
				{/if}
			</div>
		{/if}
	{:else}
		<p class="grid h-full place-items-center p-4 text-center text-muted" role="status">
			{message || 'Loading the level…'}
		</p>
	{/if}
</section>

<style>
	.controls {
		position: absolute;
		inset: auto 0 0;
		padding: 2.5rem 1rem 0.6rem;
		background: linear-gradient(transparent, rgb(4 8 20 / 0.85));
		color: white;
		transition: opacity 0.25s;
		/* The empty part above the bar belongs to the picture */
		pointer-events: none;
	}

	.controls > :global(*) {
		pointer-events: auto;
	}

	/* A clicked button keeps the focus too, but only the keyboard's shows */
	.hidden-controls:not(:has(:global(:focus-visible))) {
		opacity: 0;
	}

	.settings {
		position: absolute;
		right: 0.75rem;
		bottom: 6.2rem;
		display: grid;
		width: 15rem;
		gap: 0.5rem;
		border-radius: 0.75rem;
		background-color: rgb(4 8 20 / 0.8);
		padding: 0.85rem;
		backdrop-filter: blur(14px);
	}

	.settings > :global(div) {
		display: grid;
		grid-template-columns: 4.5rem 1fr;
	}

	/* In a small frame on another website, see the embed page */
	@container framePlayer (max-height: 22rem) {
		.controls {
			padding: 0.75rem 0.5rem 0.2rem;
		}

		.controls :global(.bar) {
			height: 1.1rem;
		}

		.controls :global(button) {
			width: 1.75rem;
			height: 1.75rem;
		}

		.controls .menu-text {
			visibility: hidden;
		}

		.settings {
			/* Over what the embed page lays on the picture */
			z-index: 1;
			top: 0.25rem;
			right: 0.25rem;
			bottom: 2.4rem;
			align-content: start;
			overflow-y: auto;
			background-color: rgb(4 8 20 / 0.96);
			padding: 0.5rem;
		}
	}
</style>
