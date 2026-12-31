<!-- @component Where a session begins: the visitor's levels, unfinished and published, and the ways to add one. -->
<script lang="ts">
	import FolderOpenIcon from 'phosphor-svelte/lib/FolderOpenIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import StepList from '#lib/components/site/StepList.svelte';
	import { downloadSizeBytes } from '#lib/generation/index.ts';
	import LearnOffer from '#lib/learn/components/LearnOffer.svelte';
	import { readLevel, type Level } from '#lib/level/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import type { ItemToUse } from '#lib/shared/workshop.ts';
	import { GenerationTask } from '../task.svelte';
	import EditorFrame from './EditorFrame.svelte';
	import LevelsInProgress from './LevelsInProgress.svelte';
	import PublishedLevels from './PublishedLevels.svelte';
	import SongSetup from './SongSetup.svelte';
	import WaitingItem from './WaitingItem.svelte';

	interface Props {
		message: string;
		isSignedIn: boolean;
		/** What the account has on the site. */
		published: LevelCard[];
		/** Chosen before the screen was opened. */
		initialSong?: File;
		/** Goes into the level that is opened. */
		itemToUse?: ItemToUse;
		onopen: (level: Level) => void;
	}

	let { message, isSignedIn, published, initialSong, itemToUse, onopen }: Props = $props();

	const task = new GenerationTask('level');

	let picker = $state.raw<HTMLInputElement>();
	let song = $state.raw(untrack(() => initialSong));
	let error = $state('');
	let downloadSize = $state<number>();
	let dragging = $state(false);

	let downloadNote = $derived.by(() => {
		if (!downloadSize) return '';
		return ` The first time, the generator is downloaded (${Math.round(downloadSize / 1e6)} MB).`;
	});
	/** Takes the item along to the level that is opened. */
	let linkSuffix = $derived.by(() => {
		if (itemToUse?.kind === 'stage') return `&stage=${itemToUse.stage.id}`;
		if (itemToUse?.kind === 'pattern') return `&pattern=${itemToUse.pattern.id}`;
		return '';
	});
	let steps = $derived([
		{ title: 'Drop a song', text: 'MP3, Ogg, M4A, FLAC, WAV or Opus.' },
		{
			title: 'Let it be charted',
			text: `It runs on your computer. Your work stays private until you publish.${downloadNote}`
		},
		{
			title: 'Make it yours',
			text: 'Improve the notes, walls and lights in 3D.'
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

	{#if itemToUse}
		<WaitingItem item={itemToUse} />
	{:else if !song}
		<LearnOffer />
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
			class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:3deg] lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] fit:pb-6"
		>
			<div class="lean-left scroll-box flex min-w-0 flex-col gap-5 max-lg:order-2">
				<LevelsInProgress title="Continue where you left off" {linkSuffix}>
					{#snippet empty()}
						<p class="text-muted">Nothing unfinished. Drop a song to begin.</p>
					{/snippet}
				</LevelsInProgress>
				{#if published.length > 0}
					<PublishedLevels levels={published} {linkSuffix} />
				{/if}
			</div>

			<div class="lean-right flex min-w-0 flex-col gap-3">
				<!-- Full loads, since the other pages must not get the editor's isolation headers -->
				<nav aria-label="Add a level" class="flex flex-col gap-3" data-sveltekit-reload>
					<MenuTile
						icon={MusicNotesIcon}
						label="Drop a song"
						color="red"
						small
						onclick={() => picker?.click()}
					/>
					<MenuTile
						icon={FolderOpenIcon}
						label="Open a level zip"
						color="blue"
						small
						onclick={() => picker?.click()}
					/>
					{#if isSignedIn}
						<MenuTile
							icon={UploadSimpleIcon}
							href={resolve('publish')}
							label="Publish a zip"
							color="red"
							small
						/>
						<MenuTile
							icon={VirtualRealityIcon}
							href={resolve('headset')}
							label="Headset"
							color="blue"
							small
						/>
					{/if}
				</nav>
				{#if !isSignedIn}
					<section class="panel scroll-box" aria-labelledby="steps-heading">
						<h2 id="steps-heading" class="mb-3 text-2xl">How it works</h2>
						<StepList {steps} />
					</section>
				{/if}
			</div>
		</div>
	{/if}
</EditorFrame>

{#if dragging && !task.running}
	<div class="drop-here" aria-hidden="true">
		<p class="neon-text menu-text text-8xl">Drop it</p>
	</div>
{/if}

<style>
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
