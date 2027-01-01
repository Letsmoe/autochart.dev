<!-- @component The editor proper: 3D view, tools and timeline around one level. -->
<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { track } from '#lib/analytics/analytics.ts';
	import { reportActivity } from '#lib/components/site/reportActivity.ts';
	import { showToast } from '#lib/components/ui/index.ts';
	import ChartBarIcon from 'phosphor-svelte/lib/ChartBarIcon';
	import ChatCircleIcon from 'phosphor-svelte/lib/ChatCircleIcon';
	import ClockCounterClockwiseIcon from 'phosphor-svelte/lib/ClockCounterClockwiseIcon';
	import DiscoBallIcon from 'phosphor-svelte/lib/DiscoBallIcon';
	import LightbulbIcon from 'phosphor-svelte/lib/LightbulbIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import PencilSimpleIcon from 'phosphor-svelte/lib/PencilSimpleIcon';
	import ShapesIcon from 'phosphor-svelte/lib/ShapesIcon';
	import { handmadeShare, writeLevel } from '#lib/level/index.ts';
	import GuidedLessonEnd from '#lib/learn/components/GuidedLessonEnd.svelte';
	import type { GuidedLesson } from '#lib/learn/guidedLessons.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import type { ItemToUse } from '#lib/shared/workshop.ts';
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
	import { threadsOn, type CommentThread } from '../commentThreads';
	import type { EditorState, TimelineMode } from '../editorState.svelte';
	import { waveformOf } from '../media';
	import { loadMissedNotes } from '../missedSpots';
	import { presenceOf } from '../presence';
	import { PaneSizes } from '../paneSizes.svelte';
	import { ProgressSaver } from '../progressSaver.svelte';
	import { sectionsOf } from '../sections';
	import { showThread } from '../sectionView';
	import { SidePanel } from '../sidePanel.svelte';
	import { Hotkeys, provideHotkeys } from '../hotkeys/hotkeys.svelte';
	import { BasicShows } from '../basicShows.svelte';
	import { Rewriting } from '../rewriting.svelte';
	import { StageLights } from '../stageLights.svelte';
	import { GenerationTask } from '../task.svelte';
	import { needsHeadsetReminder, rememberHeadsetReminder } from '../headsetReminder';
	import { HeadsetSync } from '../headsetSync.svelte';
	import { highlightOf } from '../lighting';
	import { cellsOf, cellsWith, objectsAt, usualGrid } from '../placementGrid';
	import type { Preparation } from '../tutorial/steps';
	import type { Tour } from '../tutorial/tour.svelte';
	import { createTours, type TourName } from '../tutorial/tours';
	import TutorialOverlay from '../tutorial/TutorialOverlay.svelte';
	import type { Activity } from '../activity';
	import ActivityBar from './ActivityBar.svelte';
	import CommentPanel from './CommentPanel.svelte';
	import DifficultyPanel from './DifficultyPanel.svelte';
	import EditorHeader from './EditorHeader.svelte';
	import ElementBar from './ElementBar.svelte';
	import ElementPanel from './ElementPanel.svelte';
	import ElementTools from './ElementTools.svelte';
	import HeadsetDialog from './HeadsetDialog.svelte';
	import { severityOf } from '../hints/hint';
	import HintsPanel from './HintsPanel.svelte';
	import HotkeyDialog from './HotkeyDialog.svelte';
	import LaneControls from './LaneControls.svelte';
	import LightPanel from './LightPanel.svelte';
	import NoteGrid from './NoteGrid.svelte';
	import NotePanel from './NotePanel.svelte';
	import ResizeHandle from './ResizeHandle.svelte';
	import SongPanel from './SongPanel.svelte';
	import StagePanel from './StagePanel.svelte';
	import SharingDialog from './SharingDialog.svelte';
	import SharingEnd from './SharingEnd.svelte';
	import Timeline from './Timeline.svelte';
	import TourDialog from './TourDialog.svelte';
	import UseStageDialog from './UseStageDialog.svelte';
	import VersionsPanel from './VersionsPanel.svelte';
	import ViewMenu from './ViewMenu.svelte';
	import WorkshopPattern from './WorkshopPattern.svelte';
	import type { TimelineMarks } from '../versions/changeMarks';
	import { VersionKeeper } from '../versions/versionKeeper';

	interface Props {
		editor: EditorState;
		/** Undefined without an account. */
		userId: string | undefined;
		/** Whether the account has linked one. */
		hasHeadset: boolean;
		offersBasicShows: boolean;
		onclose: () => void;
		/** Of a version to compare as the level opens, or empty. */
		comparedKey: string;
		/** From the workshop, to put into this level. */
		itemToUse?: ItemToUse;
		/** Called once the item is used or put away. */
		onitemdone: () => void;
		/** Whose tour leads through the level. */
		lesson?: GuidedLesson;
	}

	let {
		editor,
		userId,
		hasHeadset,
		offersBasicShows,
		onclose,
		comparedKey,
		itemToUse,
		onitemdone,
		lesson
	}: Props = $props();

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
	const versionKeeper = untrack(() => new VersionKeeper(editor, userId !== undefined));
	let changeMarks = $state.raw<TimelineMarks>();
	/** A mapper gets none of the owner's versions. */
	let mayShowVersions = $derived(!editor.sharing || editor.sharing.isOwner);

	let cutVolume = $state('0.25');
	let peaks = $state.raw<Float32Array>();
	let cameraMode = $state('player');
	let preview: { showChosen: () => void };
	let quality = $state('medium');
	let workLight = $state(true);
	const sidePanel = new SidePanel();
	const panelId = $props.id();
	let helping = $state(false);
	let choosingTour = $state(false);
	let choosingPeople = $state(false);
	let showingHeadset = $state(false);

	/** Also for a level without changes, which the account may not have at all. */
	let isInAccount = $derived.by(() => {
		if (editor.sharing) return editor.sharing.status === 'saved';
		return saver.status === 'account' || saver.status === 'unchanged';
	});

	/** Levels that belong to somebody else do not get to the visitor's headset. */
	let isOwnLevel = $derived(!editor.sharing || editor.sharing.isOwner);
	const headsetSync = untrack(
		() =>
			new HeadsetSync(hasHeadset, () => {
				let levelId: string | undefined;
				if (userId !== undefined && isOwnLevel) levelId = editor.progressId;
				return { levelId, isSaved: isInAccount, isOpen: showingHeadset };
			})
	);

	let comments = $derived(editor.sharing?.comments);
	let editingActivities: Activity[] = [
		{ id: 'edit', label: 'Edit', icon: PencilSimpleIcon },
		{ id: 'elements', label: 'Elements', icon: ShapesIcon },
		{ id: 'song', label: 'Song', icon: MusicNotesIcon },
		{ id: 'difficulty', label: 'Difficulties', icon: ChartBarIcon },
		{ id: 'stage', label: 'Stage', icon: DiscoBallIcon }
	];
	let checkingActivities = $derived.by(() => {
		const urgent = editor.hints.filter((hint) => severityOf(hint) !== 'ranking');
		const hintCount = urgent.length + editor.missedSpots.length;
		const activities: Activity[] = [
			{ id: 'hints', label: `Hints (${hintCount})`, icon: LightbulbIcon, count: hintCount }
		];
		if (mayShowVersions) {
			activities.push({ id: 'versions', label: 'Versions', icon: ClockCounterClockwiseIcon });
		}
		if (comments !== undefined) activities.push(commentActivity(comments.threads));
		return activities;
	});
	let activityGroups = $derived([editingActivities, checkingActivities]);
	/** The remembered tab may be missing for this level. */
	let tab = $derived.by(() => {
		const known = activityGroups.flat().some(({ id }) => id === sidePanel.tab);
		if (known) return sidePanel.tab;
		return 'edit';
	});
	let title = $derived.by(() => {
		if (tab === 'edit' && editor.mode === 'lights') return 'Lights';
		if (tab === 'edit') return 'Edit';
		if (tab === 'elements') return 'Elements';
		if (tab === 'song') return 'Song';
		if (tab === 'difficulty') return 'Difficulties';
		if (tab === 'stage') return 'Stage';
		if (tab === 'hints') return 'Hints';
		if (tab === 'versions') return 'Versions';
		return 'Comments';
	});

	function commentActivity(threads: CommentThread[]): Activity {
		const open = threads.filter(({ first }) => !first.isDone && !first.isHidden).length;
		return { id: 'comments', label: `Comments (${open})`, icon: ChatCircleIcon, count: open };
	}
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
	/** While playing, the view follows the level. */
	let shownRotation = $derived.by(() => {
		if (editor.playback.playing) return undefined;
		return editor.lane.rotation;
	});
	/** Undefined for the game's own grid. */
	let gridCells = $derived.by(() => {
		if (!placing || !editor.isExtended) {
			return undefined;
		}
		const objects = objectsAt(editor.difficulty.beatmap, editor.cursorBeat, editor.snap).filter(
			({ beat }) => editor.lane.isSeen(beat)
		);
		return cellsWith(editor.placementGrid || usualGrid, objects);
	});
	let gridFrame = $derived(editor.placementGrid && cellsOf(editor.placementGrid));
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
	/** Like the timeline, which shows cues instead while the elements are open. */
	let chosenObjects = $derived.by(() => {
		if (editor.elements.active) return undefined;
		return editor.selection;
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
		sidePanel.restore();
		if (comparedKey !== '') sidePanel.show('versions');
		cutVolume = localStorage.getItem('cut-volume') || '0.25';
		if (itemToUse) {
			showWhereUsed(itemToUse);
		} else if (lesson) {
			tours[lesson.tour].tour.startAsLesson(localStorage);
		} else {
			tours.workspace.tour.startOnFirstVisit(localStorage);
			if (!tours.workspace.tour.isRunning) remindOfHeadset();
		}
		showWhereMissed();
		return () => cutSounds.dispose();
	});

	function showWhereUsed(item: ItemToUse): void {
		if (item.kind === 'stage') {
			sidePanel.show('stage');
			return;
		}
		sidePanel.show('edit');
		editor.mode = 'notes';
	}

	function showHeadset(): void {
		rememberHeadsetReminder(localStorage);
		showingHeadset = true;
	}

	function remindOfHeadset(): void {
		if (!isOwnLevel || lesson) return;
		if (needsHeadsetReminder(localStorage, headsetSync.isLinked)) showHeadset();
	}

	function showWhereMissed(): void {
		const edited = editor;
		if (edited.publishedId === '') return;
		void loadMissedNotes(edited.publishedId).then((missed) => (edited.missed = missed));
	}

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
			sidePanel.choose('elements');
			return;
		}
		if (tab === 'elements') {
			sidePanel.choose('edit');
		}
		editor.mode = mode;
		editor.selection = new Set();
	}

	function prepareForTour(preparation: Preparation): void {
		if (preparation.tab !== undefined) {
			sidePanel.show(preparation.tab);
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

	function chooseTour(): void {
		helping = false;
		choosingTour = true;
	}

	async function takeTour(name: TourName): Promise<void> {
		choosingTour = false;
		await tick();
		// The closed dialog gave the focus back to its button; the tour takes it only from the page itself
		(document.activeElement as HTMLElement).blur();
		startTour(tours[name].tour);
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
		untrack(() => {
			saver.noticeChange(level);
			versionKeeper.notice(level);
		});
	});

	$effect(() => {
		const { sharing } = editor;
		if (sharing === undefined) return;
		const presence = presenceOf(editor);
		untrack(() => sharing.showPresence(presence));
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
			remindOfHeadset();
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
		const { progressId, sharing } = editor;
		const publishedId = sharing?.details.publishedId || editor.publishedId;
		let address = `${resolve('/(site)/publish')}?draft=${progressId}&level=${encodeURIComponent(publishedId)}`;
		if (sharing !== undefined) address += '&shared';
		window.location.assign(address);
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

	function openComment(thread: CommentThread): void {
		if (comments === undefined) return;
		sidePanel.show('comments');
		showThread(editor, comments, thread);
	}

	function showPalette(): void {
		sidePanel.show('elements');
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

<svelte:window
	onkeydown={keydown}
	onpagehide={() => editor.sharing?.leave()}
	ononline={() => editor.sharing?.hurry()}
/>

<SharingDialog bind:open={choosingPeople} {editor} {userId} {saver} />
<HeadsetDialog bind:open={showingHeadset} sync={headsetSync} />
{#if editor.sharing}
	<SharingEnd message={editor.sharing.endedMessage} {onclose} />
{/if}

<div class="flex h-screen min-h-160 flex-col">
	<EditorHeader
		{editor}
		status={editor.sharing ? editor.sharing.status : saver.status}
		onclose={close}
		onhelp={() => (helping = true)}
		ontours={chooseTour}
		onpeople={() => (choosingPeople = true)}
		onheadset={showHeadset}
		headsetSummary={headsetSync.summary}
		ondownload={download}
		onpublish={publish}
	/>

	<div class="flex min-h-0 grow flex-col md:flex-row">
		<div class="flex min-h-0 min-w-0 grow flex-col">
			<div
				class="relative min-h-40 grow md:min-h-60"
				bind:clientWidth={viewWidth}
				bind:clientHeight={viewHeight}
				onwheel={scroll}
				data-tour="view"
			>
				<PreviewCanvas
					bind:this={preview}
					highlighted={highlightOf(editor.hoveredTrack)}
					chosen={chosenObjects}
					content={editor.content}
					{song}
					seconds={editor.playback.seconds}
					playing={editor.playback.playing}
					cameraMode={cameraMode as CameraMode}
					quality={quality as Quality}
					editing={placing || (editor.elements.active && !editor.playback.playing)}
					workLight={workLight && !editor.playback.playing}
					{elementTool}
					laneRotation={shownRotation}
					{gridCells}
					{gridFrame}
					oncells={(next: CellBox[]) => (cells = next)}
					onchosenbox={(next: ScreenBox | undefined) => (chosenBox = next)}
				/>
				{#if placing}
					<NoteGrid {editor} {cells} />
				{/if}
				{#if placing && editor.lane.isOffered}
					<LaneControls {editor} />
				{/if}
				{#if editor.elements.active}
					<ElementTools {editor} bind:adding={addingElement} />
				{/if}
				<ViewMenu bind:cutVolume bind:cameraMode bind:quality bind:workLight />
				{#if hasElementBar}
					<ElementBar {editor} box={chosenBox} width={viewWidth} height={viewHeight} />
				{/if}
			</div>

			<!-- Leaves the header and enough of the 3D view to work in -->
			<div
				class="relative h-[clamp(9rem,var(--timeline-height),max(9rem,100vh-20rem))] shrink-0 max-md:min-h-36 max-md:shrink"
				style:--timeline-height={paneSizes.lengthOf('timeline', 'max(34vh, 13rem)')}
			>
				<ResizeHandle
					label="Height of the timeline"
					edge="top"
					onresize={(height: number | undefined) => paneSizes.set('timeline', height)}
				/>
				<Timeline
					{editor}
					{peaks}
					{sections}
					{rewriting}
					onmode={showMode}
					comments={threadsOn(editor.difficulty, comments?.threads)}
					chosenCommentId={comments?.chosenId}
					oncomment={openComment}
					{changeMarks}
				/>
			</div>
		</div>

		<div class="flex shrink-0 flex-col md:flex-row">
			<!-- Stays in place while closed, so that it keeps what was chosen in it -->
			<div
				class={[
					'relative w-full shrink-0 max-md:h-[min(18rem,32vh)] md:w-[clamp(20rem,var(--sidebar-width),50vw)]',
					!sidePanel.isOpen && 'hidden'
				]}
				style:--sidebar-width={paneSizes.lengthOf('sidebar', '24rem')}
			>
				<ResizeHandle
					label="Width of the side panel"
					edge="left"
					class="max-md:hidden"
					onresize={(width: number | undefined) => paneSizes.set('sidebar', width)}
				/>
				<aside
					class="h-full overflow-y-auto border-line bg-surface max-md:border-t md:border-l"
					data-tour="panels"
				>
					<div
						id={panelId}
						role="tabpanel"
						aria-labelledby="{panelId}-{tab}-tab"
						class="flex flex-col gap-3 p-3"
					>
						<h2 class="text-2xl">{title}</h2>
						{@render panel()}
					</div>
				</aside>
			</div>
			<ActivityBar
				groups={activityGroups}
				selected={tab}
				isOpen={sidePanel.isOpen}
				{panelId}
				onshow={(id: string) => sidePanel.show(id)}
				onclose={() => sidePanel.close()}
			/>
		</div>
	</div>
</div>

{#snippet panel()}
	{#if tab === 'edit' && editor.mode === 'notes'}
		{#if itemToUse?.kind === 'pattern'}
			<WorkshopPattern {editor} pattern={itemToUse.pattern} {userId} onclose={onitemdone} />
		{/if}
		<NotePanel {editor} {rewriting} />
	{:else if tab === 'edit'}
		<LightPanel {editor} onlearn={() => startTour(tours.lights.tour)} />
	{:else if tab === 'elements'}
		<ElementPanel
			{editor}
			{shows}
			onadd={showPalette}
			onlearn={() => startTour(tours.elements.tour)}
		/>
	{:else if tab === 'song'}
		<SongPanel {editor} {peaks} />
	{:else if tab === 'difficulty'}
		<DifficultyPanel {editor} {rewriting} adding={addingDifficulties} />
	{:else if tab === 'stage'}
		<StagePanel {editor} {stageLights} />
	{:else if tab === 'versions'}
		<VersionsPanel
			{editor}
			{userId}
			keeper={versionKeeper}
			initialKey={comparedKey}
			isShown={sidePanel.isOpen}
			onmarks={(marks: TimelineMarks | undefined) => (changeMarks = marks)}
		/>
	{:else if tab === 'comments' && comments}
		<CommentPanel
			{editor}
			{comments}
			{userId}
			isMapper
			openLevelId={editor.sharing?.details.viewing?.openLevelId || ''}
		/>
	{:else}
		<HintsPanel {editor} />
	{/if}
{/snippet}

{#if itemToUse?.kind === 'stage'}
	<UseStageDialog {editor} stage={itemToUse.stage} onclose={onitemdone} />
{/if}
{#if lesson && tours[lesson.tour].tour.isFinished}
	<GuidedLessonEnd {lesson} />
{/if}
<HotkeyDialog bind:open={helping} ontours={chooseTour} />
<TourDialog bind:open={choosingTour} {tours} onchoose={takeTour} />
{#each Object.values(tours) as { tour, steps } (steps)}
	{#if tour.isRunning}
		<TutorialOverlay {tour} {steps} {editor} {tab} {helping} onprepare={prepareForTour} />
	{/if}
{/each}
