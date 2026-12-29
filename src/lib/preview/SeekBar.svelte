<!-- @component Where the song is, over bars that show how busy the level gets. Drag or use the arrow keys. -->
<script lang="ts">
	import { NoteRange } from '#lib/components/ui/index.ts';
	import { densityPath, noteDensity } from './density';
	import { timeText } from './levelChoice';

	interface Props {
		seconds: number;
		durationSeconds: number;
		/** The moments of the level's notes. */
		noteSeconds: number[];
		onseek: (seconds: number) => void;
	}

	let { seconds, durationSeconds, noteSeconds, onseek }: Props = $props();

	const barCount = 110;
	const gradientId = $props.id();

	let hoverShare = $state<number>();
	let bars = $derived(densityPath(noteDensity(noteSeconds, durationSeconds, barCount)));
	let playedShare = $derived(seconds / Math.max(durationSeconds, 0.001));

	function followPointer(event: PointerEvent & { currentTarget: HTMLElement }): void {
		// Unlike the bounding box, the offset stays right in panels that lean
		const share = event.offsetX / event.currentTarget.offsetWidth;
		hoverShare = Math.min(1, Math.max(0, share));
	}
</script>

<div class="bar relative h-9">
	<svg viewBox="0 0 {barCount} 1" preserveAspectRatio="none" class="size-full" aria-hidden="true">
		<defs>
			<linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" x2={barCount}>
				<stop offset="0" stop-color="#ff2d8e" />
				<stop offset={playedShare} stop-color="#1fd0ff" />
				<stop offset={playedShare} stop-color="white" stop-opacity="0.35" />
			</linearGradient>
		</defs>
		<path d={bars} fill="url(#{gradientId})" />
	</svg>
	{#if hoverShare !== undefined}
		<span
			class="pointer-events-none absolute -top-6 -translate-x-1/2 rounded bg-night/85 px-1.5 text-xs tabular-nums"
			style:left="{hoverShare * 100}%"
		>
			{timeText(hoverShare * durationSeconds)}
		</span>
	{/if}
	<NoteRange
		edgeToEdge
		aria-label="Position"
		aria-valuetext="{timeText(seconds)} of {timeText(durationSeconds)}"
		class="seek"
		max={durationSeconds}
		step={0.1}
		bind:value={() => seconds, onseek}
		onpointermove={followPointer}
		onpointerleave={() => (hoverShare = undefined)}
	>
		<span class="cursor" style:left="{playedShare * 100}%"></span>
	</NoteRange>
</div>

<style>
	.bar > :global(.seek) {
		position: absolute;
		inset: 0;
		height: 100%;
	}

	.cursor {
		position: absolute;
		inset-block: -0.2rem;
		width: 3px;
		border-radius: 2px;
		background: white;
		box-shadow: 0 0 10px rgb(31 208 255 / 0.9);
		pointer-events: none;
		transform: translateX(-50%);
	}
</style>
