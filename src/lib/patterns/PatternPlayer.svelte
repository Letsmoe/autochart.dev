<!-- @component Shows in 3D how a pattern is played: sabers cut it over and over, slower and with sound if wanted. -->
<script lang="ts">
	import SpeakerHighIcon from 'phosphor-svelte/lib/SpeakerHighIcon';
	import SpeakerSlashIcon from 'phosphor-svelte/lib/SpeakerSlashIcon';
	import { onMount } from 'svelte';
	import { restRoom } from '#lib/menu/roomRest.svelte.ts';
	import { audibleCuts, CutSoundPlayer } from '#lib/preview/cutSounds.ts';
	import PlayerButton from '#lib/preview/PlayerButton.svelte';
	import PreviewCanvas from '#lib/preview/PreviewCanvas.svelte';
	import type { Quality } from '#lib/preview/scene.ts';
	import SeekBar from '#lib/preview/SeekBar.svelte';
	import { tempoOf, timedNotes } from '#lib/preview/timeline.ts';
	import { storedQuality } from '#lib/preview/viewOptions.ts';
	import type { PatternContent } from '#lib/shared/patterns.ts';
	import { demoOf } from './patternDemo';

	let { content }: { content: PatternContent } = $props();

	const cutVolume = 0.4;
	const cutSounds = new CutSoundPlayer();

	let seconds = $state(0);
	let isPlaying = $state(false);
	let isSlow = $state(false);
	/** Browsers allow sound only after a press. */
	let hasSound = $state(false);
	let quality = $state('medium');

	let demo = $derived(demoOf(content));
	let speed = $derived(isSlow ? 0.5 : 1);
	let notes = $derived.by(() => {
		const { beatmap, beatsPerMinute } = demo.content;
		return timedNotes(beatmap.notes, tempoOf(beatsPerMinute, beatmap.bpmEvents));
	});
	let cuts = $derived(audibleCuts(notes));

	onMount(() => {
		quality = storedQuality();
		isPlaying = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		return () => cutSounds.dispose();
	});

	$effect(() => {
		if (!isPlaying) return;
		const { durationSeconds } = demo;
		const pace = speed;
		let before = performance.now();
		let frame = requestAnimationFrame(function advance(now: number) {
			const passed = (Math.max(0, now - before) / 1000) * pace;
			before = now;
			seconds = (seconds + passed) % durationSeconds;
			frame = requestAnimationFrame(advance);
		});
		return () => cancelAnimationFrame(frame);
	});

	$effect(() => {
		if (isPlaying) return restRoom();
	});

	$effect(() => {
		if (!isPlaying || !hasSound) {
			cutSounds.stop();
			return;
		}
		cutSounds.follow(cuts, seconds, speed, cutVolume);
	});
</script>

<div
	role="group"
	aria-label="How the pattern is played"
	class="relative aspect-video overflow-hidden rounded-xl bg-night text-white"
>
	<PreviewCanvas
		content={demo.content}
		{seconds}
		playing={isPlaying}
		cameraMode="player"
		quality={quality as Quality}
		workLight
	/>
	<!-- The picture as one large play button for the pointer; the keyboard has the small one -->
	<button
		type="button"
		class="absolute inset-0 cursor-pointer"
		tabindex="-1"
		aria-hidden="true"
		onclick={() => (isPlaying = !isPlaying)}
	></button>
	<div class="absolute inset-x-0 bottom-0 bg-linear-to-t from-night/85 to-transparent px-3 pb-2">
		<SeekBar
			{seconds}
			durationSeconds={demo.durationSeconds}
			noteSeconds={notes.map((note) => note.seconds)}
			onseek={(next: number) => (seconds = next)}
		/>
		<div class="flex items-center gap-1">
			{#if isPlaying}
				<PlayerButton icon="pause" label="Pause" onclick={() => (isPlaying = false)} />
			{:else}
				<PlayerButton icon="play" label="Play" onclick={() => (isPlaying = true)} />
			{/if}
			<button
				type="button"
				class="glow press grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/20"
				aria-label="Sound"
				title="Sound"
				aria-pressed={hasSound}
				onclick={() => (hasSound = !hasSound)}
			>
				{#if hasSound}
					<SpeakerHighIcon weight="fill" class="size-5" aria-hidden="true" />
				{:else}
					<SpeakerSlashIcon weight="fill" class="size-5" aria-hidden="true" />
				{/if}
			</button>
			<button
				type="button"
				class="menu-text glow press ml-auto h-9 cursor-pointer rounded-full px-3 pt-0.5 text-lg text-white/70 hover:bg-white/20 aria-pressed:bg-white/20 aria-pressed:text-white"
				aria-pressed={isSlow}
				onclick={() => (isSlow = !isSlow)}
			>
				Half speed
			</button>
		</div>
	</div>
</div>
