<!-- @component What to generate from a song: its cover and extras, the difficulties and the stage around them. -->
<script lang="ts">
	import SparkleIcon from 'phosphor-svelte/lib/SparkleIcon';
	import SquareIcon from 'phosphor-svelte/lib/SquareIcon';
	import SwapIcon from 'phosphor-svelte/lib/SwapIcon';
	import { onDestroy, onMount } from 'svelte';
	import AiLabel from '#lib/components/site/AiLabel.svelte';
	import CoverArt from '#lib/components/site/CoverArt.svelte';
	import { Toggle } from '#lib/components/ui/index.ts';
	import { handmadeShareNeeded, type Level } from '#lib/level/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { stages } from '#lib/preview/stages/catalog.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import { densityOf, difficultiesIn } from '#lib/generation/density.ts';
	import { coverOfSong } from '../songCover';
	import { emptyFromSong, extrasFor, generateFromSong, usualAmounts } from '../generate';
	import type { GenerationTask } from '../task.svelte';
	import DifficultyChoice from './DifficultyChoice.svelte';
	import ExtraSliders from './ExtraSliders.svelte';
	import GenerationProgress from './GenerationProgress.svelte';
	import StagePicker from './StagePicker.svelte';

	interface Props {
		song: File;
		task: GenerationTask;
		onopen: (level: Level) => void;
		/** Asks for another song. */
		onchange: () => void;
	}

	let { song, task, onopen, onchange }: Props = $props();

	/** The stages the generator can light. */
	const generatorStages = [
		'The First',
		'Origins',
		'Triangle',
		'Nice',
		'Big Mirror',
		'Dragons',
		'Panic',
		'Timbaland',
		'FitBeat',
		'BTS',
		'Billie',
		'Kaleidoscope',
		'Dragons 2.0'
	];
	const stageChoices = [
		{ value: '', label: 'The one that fits the song' },
		...stages
			.filter((stage) => generatorStages.includes(stage.displayName))
			.map((stage) => ({
				value: stage.displayName,
				label: stage.displayName,
				environmentName: stage.environmentName
			}))
	];
	/** The one an empty level gets; also what is chosen at first. */
	const emptyDifficulty = 'Expert';

	let cover = $state.raw<File>();
	let coverAddress = $state('');
	let densities = $state.raw<Record<string, number>>({
		[emptyDifficulty]: densityOf(emptyDifficulty)
	});
	let stage = $state('');
	let lights = $state(true);
	let obstacles = $state({ bombs: true, walls: true });
	let amounts = $state({ ...usualAmounts });

	let songName = $derived(song.name.replace(/\.[^.]+$/, ''));

	onDestroy(() => URL.revokeObjectURL(coverAddress));

	onMount(() => void takeCoverOfSong());

	function setCover(picture: File): void {
		URL.revokeObjectURL(coverAddress);
		cover = picture;
		coverAddress = URL.createObjectURL(picture);
	}

	async function takeCoverOfSong(): Promise<void> {
		const found = await coverOfSong(song);
		if (found === undefined || !(await isReadable(found))) return;
		// Meanwhile the visitor may have chosen one
		if (cover === undefined) setCover(found);
	}

	/** A broken picture in a song file must not keep the level from being made. */
	async function isReadable(picture: File): Promise<boolean> {
		try {
			(await createImageBitmap(picture)).close();
			return true;
		} catch {
			return false;
		}
	}

	function chooseCover(event: Event): void {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (file !== undefined) setCover(file);
	}

	async function generate(): Promise<void> {
		const options = {
			difficulties: difficultiesIn(densities),
			densities,
			stage: stage || undefined,
			lights,
			...extrasFor(amounts, obstacles),
			cover
		};
		const level = await task.run((hooks) => generateFromSong(song, options, hooks));
		if (level !== undefined) onopen(level);
	}

	async function startEmpty(): Promise<void> {
		const options = { difficulties: [emptyDifficulty], stage: stage || undefined, cover };
		const level = await task.run((hooks) => emptyFromSong(song, options, hooks));
		if (level !== undefined) onopen(level);
	}
</script>

<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:13deg] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,17rem)] fit:pb-6"
>
	<section
		class={['lean-left panel scroll-box flex flex-col gap-4', task.running && 'waits']}
		aria-labelledby="song-heading"
		inert={task.running}
	>
		<h2 id="song-heading" class="text-2xl">Your song</h2>
		<label class="cover glow press w-full max-lg:max-w-sm">
			<CoverArt level={{ id: song.name, coverAddress }} class="aspect-[3/2]! w-full rounded-xl" />
			<span class="cover-hint menu-text">
				{coverAddress ? 'Another cover' : 'Add a cover'}
			</span>
			<input
				type="file"
				class="sr-only"
				accept="image/*"
				aria-label="Cover"
				onchange={chooseCover}
			/>
		</label>
		<p class="menu-text line-clamp-2 pr-1 text-2xl break-words">{songName}</p>
		<fieldset>
			<legend class="menu-text mb-2 text-xl text-muted">With</legend>
			<div class="grid grid-cols-2 gap-2">
				<Toggle label="Lights" bind:checked={lights} class="col-span-2" />
				<Toggle label="Bombs" bind:checked={obstacles.bombs} />
				<Toggle label="Walls" bind:checked={obstacles.walls} />
			</div>
			<div class="mt-3 flex flex-col gap-2">
				<ExtraSliders bind:amounts />
			</div>
		</fieldset>
	</section>

	{#if task.progress}
		<section class="panel" aria-label="Generating">
			<GenerationProgress large progress={task.progress} oncancel={() => task.cancel()} />
		</section>
	{:else}
		<div class="scroll-box flex flex-col gap-4">
			<div class="panel shrink-0">
				<DifficultyChoice bind:densities />
			</div>
			<section
				class="panel flex min-h-72 shrink! flex-col [--list-height:45vh] fit:[--list-height:none]"
				aria-label="Stage"
			>
				<StagePicker label="Stage" choices={stageChoices} bind:value={stage} />
			</section>
		</div>
	{/if}

	<div
		class={['lean-right scroll-box flex flex-col gap-3', task.running && 'waits']}
		inert={task.running}
	>
		<MenuTile
			icon={SparkleIcon}
			label="Generate level"
			color="red"
			small
			disabled={difficultiesIn(densities).length === 0}
			onclick={generate}
		/>
		<MenuTile icon={SquareIcon} label="Start empty" color="blue" small onclick={startEmpty} />
		<MenuTile icon={SwapIcon} label="Another song" color="blue" small onclick={onchange} />
		{#if task.error}
			<p class="panel text-hand-left" role="alert">{task.error}</p>
		{/if}
		<p class="panel text-sm text-muted">
			Published as it is, a generated level carries the label <AiLabel />. Once you have edited
			{wholePercent(handmadeShareNeeded)}% of it by hand, it counts as yours.
		</p>
	</div>
</div>

<style>
	.cover {
		display: block;
		cursor: pointer;
		border-radius: 0.75rem;
	}

	.cover:has(:focus-visible) {
		outline: 2px solid var(--color-hand-right);
		outline-offset: 2px;
	}

	.cover-hint {
		position: absolute;
		inset: auto 0 0;
		border-radius: 0 0 0.75rem 0.75rem;
		background: linear-gradient(transparent, rgb(4 8 20 / 0.9));
		padding: 2rem 0.9rem 0.6rem;
		font-size: 1.3rem;
	}

	/* Only what is on the panel: a translucent panel would not blur what is behind it */
	.waits > :global(*) {
		opacity: 0.45;
		transition: opacity 300ms;
	}
</style>
