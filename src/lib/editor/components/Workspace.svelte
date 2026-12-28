<!-- @component The editor proper: 3D view, tools and timeline around one level. -->
<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { track } from '#lib/analytics/analytics.ts';
	import { reportActivity } from '#lib/components/site/reportActivity.ts';
	import { showToast, Tabs } from '#lib/components/ui/index.ts';
	import { handmadeShare, writeLevel } from '#lib/level/index.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import type { ScreenBox } from '#lib/preview/chosenBox.ts';
	import type { CellBox } from '#lib/preview/gridProjection.ts';
	import type { ElementPlace } from '#lib/preview/elementGizmo.ts';
	import PreviewCanvas from '#lib/preview/PreviewCanvas.svelte';
	import { audibleCuts, CutSoundPlayer } from '#lib/preview/cutSounds.ts';
	import { storedCutSounds } from '#lib/preview/cutSoundStore.ts';
	import type { CameraMode, Quality } from '#lib/preview/scene.ts';
	import { timedNotes } from '#lib/preview/timeline.ts';
	import { storedQuality, storedWorkLight } from '#lib/preview/viewOptions.ts';
	import type { EditorState, TimelineMode } from '../editorState.svelte';
	import { waveformOf } from '../media';
	import { PaneSizes } from '../paneSizes.svelte';
	import { ProgressSaver } from '../progressSaver.svelte';
	import { sectionsOf } from '../sections';
	import { Hotkeys, provideHotkeys } from '../hotkeys/hotkeys.svelte';
	import { BasicShows } from '../basicShows.svelte';
	import { Rewriting } from '../rewriting.svelte';
	import { StageLights } from '../stageLights.svelte';
	import { GenerationTask } from '../task.svelte';
	import { highlightOf } from '../lighting';
	import type { Preparation } from '../tutorial/steps';
	import type { Tour } from '../tutorial/tour.svelte';
	import { createTours } from '../tutorial/tours';
	import TutorialOverlay from '../tutorial/TutorialOverlay.svelte';
	import DifficultyPanel from './DifficultyPanel.svelte';
	import EditorHeader from './EditorHeader.svelte';
	import ElementBar from './ElementBar.svelte';
	import ElementPanel from './ElementPanel.svelte';
	import ElementTools from './ElementTools.svelte';
	import HintsPanel from './HintsPanel.svelte';
	import HotkeyDialog from './HotkeyDialog.svelte';
	import LightPanel from './LightPanel.svelte';
	import NoteGrid from './NoteGrid.svelte';
	import NotePanel from './NotePanel.svelte';
	import ResizeHandle from './ResizeHandle.svelte';
	import SongPanel from './SongPanel.svelte';
	import StagePanel from './StagePanel.svelte';
	import Timeline from './Timeline.svelte';
	import ViewMenu from './ViewMenu.svelte';

	interface Props {
		editor: EditorState;
		offersBasicShows: boolean;
		onclose: () => void;
	}

	let { editor, offersBasicShows, onclose }: Props = $props();

	/** Pixels of the wheel for one line of the grid. */
	const scrollPerStep = 60;
	const cutSounds = new CutSoundPlayer();
	const hotkeys = provideHotkeys(new Hotkeys());
	const paneSizes = new PaneSizes();
	const tours = untrack(() => createTours(offersBasicShows));
	// Kept here, so that they go on while another tab is open
	const addingDifficulties = new GenerationTask('difficulties');
	const rewriting = untrack(() => new Rewriting(editor));
	const shows = untrack(() => {
		if (offersBasicShows) return new BasicShows(editor);
		return undefined;
	});
	const stageLights = untrack(() => new StageLights(editor));
	const saver = untrack(() => new ProgressSaver(editor));

	let cutVolume = $state('0.25');
	let peaks = $state.raw<Float32Array>();
	let cameraMode = $state('player');
	let preview: { showChosen: () => void };
	let quality = $state('medium');
	let workLight = $state(true);
	let tab = $state('edit');
	let helping = $state(false);

	let tabs = $derived([
		{ id: 'edit', label: 'Edit' },
		{ id: 'elements', label: 'Elements' },
		{ id: 'song', label: 'Song' },
		{ id: 'difficulty', label: 'Difficulties' },
		{ id: 'stage', label: 'Stage' },
		{ id: 'hints', label: `Hints (${editor.hints.length})` }
	]);
	let cells = $state.raw<CellBox[]>([]);
	let addingElement = $state(false);
	let chosenBox = $state.raw<ScreenBox>();
	let viewWidth = $state(0);
	let viewHeight = $state(0);
	let scrolled = 0;
	/** The grid lies over the 3D view only where the two line up. */
	let placing = $derived(
		editor.mode === 'notes' &&
			cameraMode === 'player' &&
			!editor.playback.playing &&
			!editor.elements.active
	);
	let elementTool = $derived.by(() => {
		const { elements } = editor;
		if (!elements.active) {
			return undefined;
		}
		let place: ElementPlace | undefined;
		if (!editor.playback.playing) {
			place = elements.shown;
		}
		return {
			outlinedIds: elements.outlinedIds,
			hoveredIds: elements.hoveredIds,
			step: elements.step,
			mainId: elements.main?.id,
			place,
			pivot: elements.mainPivot,
			handles: elements.handles,
			onselect: (id: string | undefined, adding: boolean) => elements.pick(id, adding),
			onchange: (id: string, place: Partial<ElementPlace>, drag: string) =>
				elements.place(id, place, drag),
			ondragging: (isDragging: boolean) => (elements.isDragging = isDragging)
		};
	});
	let hasElementBar = $derived(
		editor.elements.active &&
			editor.elements.selected.length > 0 &&
			!editor.playback.playing &&
			!addingElement
	);
	let sections = $derived(sectionsOf(editor.level));
	let song = $derived(songOf(editor.level));
	let cuts = $derived(audibleCuts(timedNotes(editor.difficulty.beatmap.notes, editor.tempo)));

	onMount(() => {
		quality = storedQuality();
		workLight = storedWorkLight();
		paneSizes.restore();
		cutVolume = localStorage.getItem('cut-volume') || '0.25';
		tours.workspace.tour.startOnFirstVisit(localStorage);
		return () => cutSounds.dispose();
	});

	$effect(() => {
		editor.elements.active = tab === 'elements';
	});

	// Elements lie all around the lane, out of sight from the player's place
	$effect(() => {
		if (tab !== 'elements') {
			return;
		}
		const cameraBefore = untrack(() => cameraMode);
		cameraMode = 'free';
		return () => {
			cameraMode = cameraBefore;
		};
	});

	$effect(() => {
		if (tab === 'elements') {
			untrack(() => startOnFirstVisit(tours.elements.tour));
		}
		if (tab === 'edit' && editor.mode === 'lights') {
			untrack(() => startOnFirstVisit(tours.lights.tour));
		}
	});

	function startOnFirstVisit(tour: Tour): void {
		if (Object.values(tours).some((other) => other.tour.isRunning)) {
			return;
		}
		tour.startOnFirstVisit(localStorage);
	}

	onDestroy(() => {
		addingDifficulties.cancel();
		rewriting.cancel();
		shows?.cancel();
		stageLights.cancel();
	});

	function showMode(mode: TimelineMode): void {
		if (mode === 'elements') {
			tab = 'elements';
			return;
		}
		if (tab === 'elements') {
			tab = 'edit';
		}
		editor.mode = mode;
		editor.selection = new Set();
	}

	function prepareForTour(preparation: Preparation): void {
		if (preparation.tab !== undefined) {
			tab = preparation.tab;
		}
		if (preparation.mode !== undefined && preparation.mode !== editor.mode) {
			editor.mode = preparation.mode;
			editor.selection = new Set();
		}
		if (preparation.clearSelection) {
			editor.selection = new Set();
		}
		if (preparation.placing) {
			editor.playback.pause();
			cameraMode = 'player';
		}
	}

	async function restartTour(): Promise<void> {
		helping = false;
		await tick();
		// The closed dialog gave the focus back to its button; the tour takes it only from the page itself
		(document.activeElement as HTMLElement).blur();
		startTour(tours.workspace.tour);
	}

	function startTour(tour: Tour): void {
		for (const other of Object.values(tours)) {
			other.tour.leave();
		}
		tour.start();
	}

	async function showChosen(): Promise<void> {
		cameraMode = 'free';
		await tick();
		preview.showChosen();
	}

	$effect(() => {
		if (editor.playback.playing) {
			storedCutSounds()
				.then((files) => cutSounds.use(files))
				.catch((failure: unknown) => console.error(failure));
		}
	});

	$effect(() => {
		const { playing, seconds, speed } = editor.playback;
		if (!playing || cutVolume === '0') {
			cutSounds.stop();
			return;
		}
		cutSounds.follow(cuts, seconds, speed, Number(cutVolume));
	});

	$effect(() => {
		if (song === undefined) {
			return;
		}
		waveformOf(song).then(
			(next) => (peaks = next),
			() => (peaks = undefined)
		);
	});

	$effect(() => {
		const { level } = editor;
		untrack(() => saver.noticeChange(level));
	});

	async function close(): Promise<void> {
		try {
			await saver.finish();
		} catch {
			showToast('The browser could not keep a copy of your work. Download it first.', 'error');
			return;
		}
		onclose();
	}

	async function download(): Promise<void> {
		try {
			const archive = await writeLevel(editor.level);
			const link = document.createElement('a');
			link.href = URL.createObjectURL(new Blob([archive as BlobPart], { type: 'application/zip' }));
			const name = `${editor.level.info.songName || 'level'}`.replaceAll(/[/\\:*?"<>|]/g, '');
			link.download = `${name}.zip`;
			link.click();
			reportActivity('levelExported');
			track('level exported', { handmadePercent: wholePercent(handmadeShare(editor.level)) });
			setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
		} catch (failure) {
			showToast((failure as Error).message, 'error');
		}
	}

	/** Goes to the site's own page for it, which takes the level from the draft. */
	async function publish(): Promise<void> {
		try {
			await saver.save();
		} catch {
			showToast(
				'That did not work in this browser. Download the level and publish the zip.',
				'error'
			);
			return;
		}
		const { progressId, publishedId } = editor;
		window.location.assign(
			`${resolve('/(site)/publish')}?draft=${progressId}&level=${encodeURIComponent(publishedId)}`
		);
	}

	function keydown(event: KeyboardEvent): void {
		hotkeys.handle(event, {
			editor,
			rewriting,
			download: () => void download(),
			showHelp: () => {
				helping = true;
			},
			showPalette,
			showChosen: () => void showChosen()
		});
	}

	function showPalette(): void {
		tab = 'elements';
		addingElement = true;
	}

	/** Away from the visitor is forward in the song. The free camera zooms instead. */
	function scroll(event: WheelEvent): void {
		if (cameraMode !== 'player') {
			return;
		}
		event.preventDefault();
		scrolled -= event.deltaY;
		const steps = Math.trunc(scrolled / scrollPerStep);
		if (steps !== 0) {
			scrolled -= steps * scrollPerStep;
			editor.stepCursor(steps);
		}
	}
</script>

<svelte:window onkeydown={keydown} />

<div class="flex h-screen min-h-160 flex-col">
	<EditorHeader
		{editor}
		status={saver.status}
		onclose={close}
		onhelp={() => (helping = true)}
		ondownload={download}
		onpublish={publish}
	/>

	<div class="flex min-h-0 grow flex-col md:flex-row">
		<div
			class="relative min-h-60 grow"
			bind:clientWidth={viewWidth}
			bind:clientHeight={viewHeight}
			onwheel={scroll}
			data-tour="view"
		>
			<PreviewCanvas
				bind:this={preview}
				highlighted={highlightOf(editor.hoveredTrack)}
				content={editor.content}
				{song}
				seconds={editor.playback.seconds}
				playing={editor.playback.playing}
				cameraMode={cameraMode as CameraMode}
				quality={quality as Quality}
				editing={placing || (editor.elements.active && !editor.playback.playing)}
				workLight={workLight && !editor.playback.playing}
				{elementTool}
				oncells={(next: CellBox[]) => (cells = next)}
				onchosenbox={(next: ScreenBox | undefined) => (chosenBox = next)}
			/>
			{#if placing}
				<NoteGrid {editor} {cells} />
			{/if}
			{#if editor.elements.active}
				<ElementTools {editor} bind:adding={addingElement} />
			{/if}
			<ViewMenu bind:cutVolume bind:cameraMode bind:quality bind:workLight />
			{#if hasElementBar}
				<ElementBar {editor} box={chosenBox} width={viewWidth} height={viewHeight} />
			{/if}
		</div>
		<div
			class="relative w-full shrink-0 md:w-[clamp(22.5rem,var(--sidebar-width),60vw)]"
			style:--sidebar-width={paneSizes.lengthOf('sidebar', '24rem')}
		>
			<ResizeHandle
				label="Width of the side panel"
				edge="left"
				class="max-md:hidden"
				onresize={(width: number | undefined) => paneSizes.set('sidebar', width)}
			/>
			<aside class="h-full overflow-y-auto border-l border-line bg-surface" data-tour="panels">
				<Tabs {tabs} bind:selected={tab} label="Panels" class="p-3 pt-1" tight>
					{#snippet panel(selected)}
						{#if selected === 'edit' && editor.mode === 'notes'}
							<NotePanel {editor} {rewriting} />
						{:else if selected === 'edit'}
							<LightPanel {editor} onlearn={() => startTour(tours.lights.tour)} />
						{:else if selected === 'elements'}
							<ElementPanel
								{editor}
								{shows}
								onadd={showPalette}
								onlearn={() => startTour(tours.elements.tour)}
							/>
						{:else if selected === 'song'}
							<SongPanel {editor} {peaks} />
						{:else if selected === 'difficulty'}
							<DifficultyPanel {editor} {rewriting} adding={addingDifficulties} />
						{:else if selected === 'stage'}
							<StagePanel {editor} {stageLights} />
						{:else}
							<HintsPanel {editor} />
						{/if}
					{/snippet}
				</Tabs>
			</aside>
		</div>
	</div>

	<!-- Leaves the header and enough of the 3D view to work in -->
	<div
		class="relative h-[clamp(9rem,var(--timeline-height),max(9rem,100vh-20rem))] shrink-0"
		style:--timeline-height={paneSizes.lengthOf('timeline', 'max(34vh, 13rem)')}
	>
		<ResizeHandle
			label="Height of the timeline"
			edge="top"
			onresize={(height: number | undefined) => paneSizes.set('timeline', height)}
		/>
		<Timeline {editor} {peaks} {sections} {rewriting} onmode={showMode} />
	</div>
</div>

<HotkeyDialog bind:open={helping} ontour={restartTour} />
{#each Object.values(tours) as { tour, steps } (steps)}
	{#if tour.isRunning}
		<TutorialOverlay {tour} {steps} {editor} {tab} {helping} onprepare={prepareForTour} />
	{/if}
{/each}
