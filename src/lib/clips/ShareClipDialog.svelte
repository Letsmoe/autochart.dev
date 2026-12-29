<!-- @component Picks a part of a play and makes a vertical video of it, all in this browser. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Dialog, ProgressBar, showToast, Slider } from '#lib/components/ui/index.ts';
	import { timeText } from '#lib/preview/levelChoice.ts';
	import type { ClipFormat } from './encoding';
	import { ClipPlayer } from './player';
	import { renderClip } from './render';
	import { fittedSpan, longestSpanSeconds, shortestSpanSeconds } from './span';
	import { ClipStudio, type ClipMaterial } from './studio';

	interface Props {
		material: ClipMaterial;
		format: ClipFormat;
		/** To post along with the video, where the song asks for it. */
		credit: string;
		fileName: string;
		onclose: () => void;
	}

	let { material, format, credit, fileName, onclose }: Props = $props();

	let canvas: HTMLCanvasElement;
	let studio = $state.raw<ClipStudio>();
	let player: ClipPlayer | undefined;
	let start = $state(0);
	let length = $state(0);
	let playSeconds = $state(0);
	let playing = $state(false);
	let progress = $state<number>();
	let video = $state.raw<{ file: File; address: string }>();
	let message = $state('');
	let rendering: AbortController | undefined;
	let canShare = $derived(video !== undefined && navigator.canShare?.({ files: [video.file] }));

	function forgetVideo(): void {
		if (video !== undefined) URL.revokeObjectURL(video.address);
		video = undefined;
	}

	function showStill(): void {
		player?.stop();
		playing = false;
		if (studio === undefined) return;
		studio.span = fittedSpan({ start, length }, playSeconds);
		({ start, length } = studio.span);
		forgetVideo();
		// Past the fade and with the title on it
		studio.draw(1);
	}

	async function play(): Promise<void> {
		playing = true;
		await player?.play();
	}

	function pause(): void {
		player?.stop();
		playing = false;
	}

	async function move(): Promise<void> {
		showStill();
		await play();
	}

	async function open(): Promise<void> {
		const opened = await ClipStudio.open(canvas, material);
		// Closed while it loaded
		if (!canvas.isConnected) {
			opened.dispose();
			return;
		}
		studio = opened;
		player = new ClipPlayer(opened);
		playSeconds = opened.playSeconds;
		({ start, length } = opened.span);
		await play();
	}

	async function make(): Promise<void> {
		if (studio === undefined) return;
		pause();
		forgetVideo();
		message = '';
		progress = 0;
		rendering = new AbortController();
		const { signal } = rendering;
		try {
			const watch = { signal, onprogress: (fraction: number) => (progress = fraction) };
			const made = await renderClip(studio, format, watch);
			const file = new File([made], fileName, { type: made.type });
			video = { file, address: URL.createObjectURL(file) };
		} catch (failure) {
			if (!signal.aborted) {
				console.error(failure);
				message = 'The video could not be made.';
			}
		}
		progress = undefined;
	}

	async function share(): Promise<void> {
		if (video === undefined) return;
		try {
			await navigator.share({ files: [video.file] });
		} catch (failure) {
			// Closing the system's window is no failure
			console.warn(failure);
		}
	}

	async function copyCredit(): Promise<void> {
		await navigator.clipboard.writeText(credit);
		showToast('Copied.', 'success');
	}

	onMount(() => {
		open().catch((failure: unknown) => {
			console.error(failure);
			message = 'The clip could not be prepared.';
		});
		return () => {
			rendering?.abort();
			player?.dispose();
			studio?.dispose();
			forgetVideo();
		};
	});
</script>

<Dialog open title="Share clip" {onclose} class="w-[min(46rem,calc(100vw-2rem))]">
	<div class="grid items-start gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
		<canvas
			bind:this={canvas}
			class="mx-auto aspect-9/16 h-[min(62vh,34rem)] rounded-lg bg-night"
			aria-label="Preview of the clip"
		></canvas>
		<div class="flex flex-col gap-4">
			{#if message}
				<p class="text-sm text-warning" role="alert">{message}</p>
			{/if}
			{#if studio === undefined}
				<p class="text-sm text-muted" role="status">Loading…</p>
			{:else}
				<Slider
					label="Start"
					min={0}
					max={Math.max(0, playSeconds - length)}
					step={0.5}
					format={timeText}
					bind:value={start}
					disabled={progress !== undefined}
					oninput={showStill}
					onchange={move}
				/>
				<Slider
					label="Length"
					min={Math.min(shortestSpanSeconds, playSeconds)}
					max={Math.min(longestSpanSeconds, playSeconds)}
					format={(seconds: number) => `${Math.round(seconds)} s`}
					bind:value={length}
					disabled={progress !== undefined}
					oninput={showStill}
					onchange={move}
				/>
				{#if progress !== undefined}
					<ProgressBar label="Making the video" fraction={progress} />
					<Button variant="secondary" onclick={() => rendering?.abort()}>Cancel</Button>
				{:else}
					{#if playing}
						<Button variant="secondary" onclick={pause}>Pause</Button>
					{:else}
						<Button variant="secondary" onclick={play}>Play</Button>
					{/if}
					{#if video === undefined}
						<Button onclick={make}>Make video</Button>
					{:else}
						<Button href={video.address} download={fileName}>Download</Button>
						{#if canShare}
							<Button onclick={share}>Share</Button>
						{/if}
					{/if}
				{/if}
				{#if credit}
					<p class="text-xs break-words whitespace-pre-line text-muted">{credit}</p>
					<Button variant="ghost" size="small" onclick={copyCredit}>Copy credit</Button>
				{/if}
			{/if}
		</div>
	</div>
</Dialog>
