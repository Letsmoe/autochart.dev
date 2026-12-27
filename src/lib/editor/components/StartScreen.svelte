<!-- @component Where a session begins: a song to generate from, a level to open, or one to go on with. -->
<script lang="ts">
	import FolderOpenIcon from 'phosphor-svelte/lib/FolderOpenIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import { onDestroy, onMount } from 'svelte';
	import StepList from '#lib/components/site/StepList.svelte';
	import { downloadSizeBytes } from '#lib/generation/index.ts';
	import { readLevel, type Level } from '#lib/level/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { GenerationTask } from '../task.svelte';
	import EditorFrame from './EditorFrame.svelte';
	import LevelsInProgress from './LevelsInProgress.svelte';
	import SongSetup from './SongSetup.svelte';

	interface Props {
		message: string;
		onopen: (level: Level) => void;
	}

	let { message, onopen }: Props = $props();

	const task = new GenerationTask('level');

	let picker = $state.raw<HTMLInputElement>();
	let song = $state.raw<File>();
	let error = $state('');
	let downloadSize = $state<number>();
	let dragging = $state(false);

	let downloadNote = $derived.by(() => {
		if (!downloadSize) return '';
		return ` The first time, the generator is downloaded (${Math.round(downloadSize / 1e6)} MB).`;
	});
	let steps = $derived([
		{ title: 'Drop a song', text: 'MP3, Ogg, M4A, FLAC, WAV or Opus.' },
		{
			title: 'Let it be charted',
			text: `This happens on your own computer. With an account, the song and your work are kept there, and nobody else gets them before you publish.${downloadNote}`
		},
		{
			title: 'Make it yours',
			text: 'What you get is a first draft. Improve the notes, walls and lights with your own ideas while you watch it in 3D.'
		}
	]);

	onMount(() => {
		void downloadSizeBytes().then((bytes) => (downloadSize = bytes));
	});
	onDestroy(() => task.cancel());

	async function openArchive(file: File): Promise<void> {
		try {
			const bytes = new Uint8Array(await file.arrayBuffer());
			onopen(await readLevel(bytes, { dropOtherFiles: true }));
		} catch (failure) {
			error = (failure as Error).message;
		}
	}

	function choose(file: File | undefined): void {
		if (file === undefined) {
			return;
		}
		error = '';
		if (file.name.toLowerCase().endsWith('.zip')) {
			void openArchive(file);
			return;
		}
		song = file;
	}

	/** Emptied afterwards, so that the same file can be chosen again. */
	function chooseFrom(input: HTMLInputElement): void {
		choose(input.files?.[0]);
		input.value = '';
	}

	function dragOver(event: DragEvent): void {
		event.preventDefault();
		dragging = true;
	}

	function drop(event: DragEvent): void {
		event.preventDefault();
		dragging = false;
		if (!task.running) {
			choose(event.dataTransfer?.files[0]);
		}
	}

	/** The events of leaving also come for every element inside the window. */
	function dragLeave(event: DragEvent): void {
		if (event.relatedTarget === null) dragging = false;
	}
</script>

<svelte:window ondragover={dragOver} ondragleave={dragLeave} ondrop={drop} />

<EditorFrame title="Make a level">
	{#if message}
		<p class="panel mb-4 text-hand-left" role="alert">{message}</p>
	{/if}
	{#if error}
		<p class="panel mb-4 text-hand-left" role="alert">{error}</p>
	{/if}

	<input
		bind:this={picker}
		type="file"
		class="hidden"
		accept="audio/*,.egg,.ogg,.opus,.flac,.zip"
		aria-label="Song or level zip"
		disabled={task.running}
		onchange={(event) => chooseFrom(event.currentTarget)}
	/>

	{#if song}
		{#key song}
			<SongSetup {song} {task} {onopen} onchange={() => picker?.click()} />
		{/key}
	{:else}
		<div
			class="room fills my-auto grid grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:13deg] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.2fr)_minmax(0,1fr)] fit:items-center fit:pb-6"
		>
			<div class="lean-left flex min-w-0 flex-col max-lg:order-3">
				<LevelsInProgress title="Continue where you left off" class="scroll-box">
					{#snippet empty()}
						<p class="text-muted">Nothing unfinished. What you make here waits here.</p>
					{/snippet}
				</LevelsInProgress>
			</div>

			<div class="grid gap-3">
				<MenuTile
					label="Drop a song"
					hint="or click to choose one"
					color="red"
					class="drop-tile"
					icon={MusicNotesIcon}
					onclick={() => picker?.click()}
				/>
				<MenuTile
					icon={FolderOpenIcon}
					label="Open a level zip"
					color="blue"
					small
					onclick={() => picker?.click()}
				/>
			</div>

			<section class="lean-right panel scroll-box" aria-labelledby="steps-heading">
				<h2 id="steps-heading" class="mb-3 text-2xl">How it works</h2>
				<StepList {steps} />
			</section>
		</div>
	{/if}
</EditorFrame>

{#if dragging && !task.running}
	<div class="drop-here" aria-hidden="true">
		<p class="neon-text menu-text text-8xl">Drop it</p>
	</div>
{/if}

<style>
	div > :global(.drop-tile.drop-tile) {
		height: clamp(10rem, 100vh - 26rem, 20rem);
	}

	.drop-here {
		position: fixed;
		inset: 0.75rem;
		z-index: 30;
		display: grid;
		place-items: center;
		pointer-events: none;
		border-radius: 1.6rem;
		background-color: rgb(4 8 20 / 0.6);
		backdrop-filter: blur(10px);
		box-shadow:
			inset 0 0 0 3px var(--neon-pink),
			inset 0 0 60px -10px var(--neon-pink);
	}
</style>
