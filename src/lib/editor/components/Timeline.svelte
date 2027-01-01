<!-- @component The song from left to right: grid, waveform and every object or light event. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Select, showToast } from '#lib/components/ui/index.ts';
	import type { LevelObject } from '#lib/level/index.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import { snapChoices, type EditorState, type TimelineMode } from '../editorState.svelte';
	import { commentAt, drawCommentMarks } from '../commentMarks';
	import type { CommentThread } from '../commentThreads';
	import type { Section } from '../media';
	import { drawRotationMarks } from '../rotationMarks';
	import { neighboursOf } from '../presence';
	import { ObjectWheel } from '../objectWheel';
	import type { Rewriting } from '../rewriting.svelte';
	import { SongSpectrogram } from '../spectrogram/songSpectrogram.svelte';
	import {
		drawTimeline,
		itemAt,
		labelWidth,
		secondsAtX,
		spectrogramHeight,
		waveBottom,
		xOfBeat,
		type Box,
		type View
	} from '../timelineDrawing';
	import { cueModel, lightModel, noteModel } from '../timelineModel';
	import { ghostOf, patternOver, placePattern, type PatternGhost } from '../patternDrag';
	import {
		middleButton,
		pressTimeline,
		pressToLook,
		type Drag,
		type Point
	} from '../timelinePointer';
	import { timelineMenu, type MenuPlace } from '../timelineMenu';
	import type { TimelineMarks } from '../versions/changeMarks';
	import BeatDialog from './BeatDialog.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import CueMenu from './CueMenu.svelte';
	import IconButton from './IconButton.svelte';
	import Kbd from './Kbd.svelte';
	import SelectionMenu from './SelectionMenu.svelte';
	import TrackChoice from './TrackChoice.svelte';

	interface Props {
		editor: EditorState;
		peaks: Float32Array | undefined;
		sections: Section[];
		/** Missing for those who only look. */
		rewriting?: Rewriting;
		/** For those who only look. */
		isReadOnly?: boolean;
		/** Leaves out the switch between notes, lights and elements. */
		hasFixedMode?: boolean;
		/** Called when the visitor wants to work on something else. */
		onmode: (mode: TimelineMode) => void;
		/** Those on the shown difficulty. */
		comments?: CommentThread[];
		chosenCommentId?: string;
		oncomment?: (thread: CommentThread) => void;
		/** Called when the visitor goes somewhere else in the song. */
		onmove?: () => void;
		/** Those of a comparison of two versions. */
		changeMarks?: TimelineMarks;
	}

	let {
		editor,
		peaks,
		sections,
		rewriting,
		isReadOnly = false,
		hasFixedMode = false,
		onmode,
		comments = [],
		chosenCommentId = '',
		oncomment,
		onmove,
		changeMarks
	}: Props = $props();

	const smallestNoteLane = 30;
	const smallestLightLane = 20;
	const largestCueLane = 44;
	const speedOptions = [0.25, 0.5, 0.75, 1, 1.5].map((speed) => ({
		value: String(speed),
		label: `${speed}×`
	}));
	const zoomLimits = [20, 800];
	const snapOptions = snapChoices.map((snap) => ({ value: String(snap), label: `1/${snap}` }));
	const dragThreshold = 4;
	/** So near to an end of the view a dragged pattern moves the song on. */
	const edgePixels = 32;
	const edgeStepMilliseconds = 90;
	const modes = [
		{ id: 'notes', label: 'Notes' },
		{ id: 'lights', label: 'Lights' },
		{ id: 'elements', label: 'Elements' }
	] as const;

	const spectrogram = new SongSpectrogram();

	let canvas: HTMLCanvasElement;
	let width = $state(800);
	let availableHeight = $state(0);
	let scrollTop = $state(0);
	let zoom = $state(140);
	let area = $state.raw<Box>();
	let drag: Drag | undefined;
	let pressedAt: Point = { x: 0, y: 0 };
	let moved = false;
	let isOnComment = $state(false);
	let isOnObject = $state(false);
	let isHolding = $state(false);
	let menuPlace = $state.raw<MenuPlace & Point>();
	let ghost = $state.raw<PatternGhost>();
	let lastEdgeStep = 0;
	/** From the top of what is in sight. Undefined while the pointer is not on the canvas. */
	let pointed: Point | undefined;
	const objectWheel = new ObjectWheel();

	let shownMode: TimelineMode = $derived.by(() => {
		if (editor.elements.active) {
			return 'elements';
		}
		return editor.mode;
	});
	let model = $derived.by(() => {
		if (shownMode === 'elements') {
			const { inTimeline, show } = editor.elements;
			return cueModel(inTimeline, show, editor.content.colors);
		}
		if (shownMode === 'notes') {
			return noteModel(editor.difficulty.beatmap, editor.content.colors, editor.columnSpan);
		}
		return lightModel(editor.difficulty.beatmap, editor.shownTracks, editor.content.colors);
	});
	let song = $derived(songOf(editor.level));
	let lanesTop = $derived.by(() => {
		if (spectrogram.isShown) {
			return waveBottom + spectrogramHeight;
		}
		return waveBottom;
	});
	let shownTiles = $derived.by(() => {
		if (spectrogram.isShown) {
			return spectrogram.tiles;
		}
		return [];
	});
	/** The lanes share the height there is, as long as they stay large enough to click. */
	let laneHeight = $derived.by(() => {
		const share = Math.floor((availableHeight - lanesTop) / model.labels.length);
		if (shownMode === 'notes') {
			return Math.max(smallestNoteLane, share);
		}
		if (shownMode === 'elements') {
			return Math.min(largestCueLane, Math.max(smallestLightLane, share));
		}
		return Math.max(smallestLightLane, share);
	});
	let height = $derived(Math.max(availableHeight, lanesTop + model.labels.length * laneHeight));
	/** Neither while the selection is still being made nor while it runs away from under the bar. */
	let isSettled = $derived(area === undefined && !editor.playback.playing);
	let menu = $derived.by(() => {
		if (isReadOnly) {
			return undefined;
		}
		if (rewriting?.running) {
			return 'selection';
		}
		if (shownMode === 'elements' && isSettled && editor.elements.hasChosenCues) {
			return 'cues';
		}
		if (shownMode !== 'elements' && isSettled && editor.hasChosen) {
			return 'selection';
		}
		return undefined;
	});
	let cursor = $derived.by(() => {
		if (isHolding) {
			return 'cursor-grabbing';
		}
		if (isOnComment) {
			return 'cursor-pointer';
		}
		if (isOnObject) {
			return 'cursor-grab';
		}
		return '';
	});
	/** Also set while the pointer is on the same thing in a panel. */
	let hoveredLane = $derived.by(() => {
		const { elements, hoveredTrack, shownTracks } = editor;
		if (shownMode === 'lights') {
			return shownTracks.findIndex((track) => track === hoveredTrack);
		}
		if (shownMode === 'elements' && elements.hoveredId !== undefined) {
			// The first lane is the stage's
			return [undefined, ...elements.inTimeline].findIndex(
				(thing) => thing?.id === elements.hoveredId
			);
		}
		return -1;
	});
	let menuX = $derived.by(() => {
		if (editor.timelineSelection.size === 0) {
			return width / 2;
		}
		const beats = [...editor.timelineSelection].map((item) => item.beat);
		return (xOfBeat(view(), Math.min(...beats)) + xOfBeat(view(), Math.max(...beats))) / 2;
	});

	function view(): View {
		return {
			width,
			height,
			scrollTop,
			shownHeight: availableHeight,
			zoom,
			lanesTop,
			laneHeight,
			cursorSeconds: editor.playback.seconds,
			snap: editor.snap,
			tempo: editor.tempo
		};
	}

	onMount(() => spectrogram.restore());

	$effect(() => {
		if (!spectrogram.isShown || song === undefined) {
			return;
		}
		const stopping = new AbortController();
		untrack(() => spectrogram.draw(song, stopping.signal)).catch((failure: unknown) => {
			if (stopping.signal.aborted) {
				return;
			}
			console.error(failure);
			showToast('The spectrogram could not be made in this browser.', 'error');
		});
		return () => stopping.abort();
	});

	/** Setting a size makes the browser take new memory for the picture, even if it stays the same. */
	function fitCanvas(across: number, down: number): void {
		if (canvas.width !== across || canvas.height !== down) {
			canvas.width = across;
			canvas.height = down;
		}
	}

	$effect(() => {
		const scale = window.devicePixelRatio;
		fitCanvas(Math.round(width * scale), Math.round(availableHeight * scale));
		const context = canvas.getContext('2d') as CanvasRenderingContext2D;
		context.setTransform(scale, 0, 0, scale, 0, 0);
		drawTimeline(context, {
			view: view(),
			model,
			selection: editor.timelineSelection,
			peaks,
			spectrogram: shownTiles,
			sections,
			span: editor.span,
			area,
			hoveredLane,
			neighbours: neighboursOf(editor),
			drawMarks: (target) => {
				drawRotationMarks(target, view(), editor.difficulty.beatmap);
				drawCommentMarks(target, view(), comments, chosenCommentId);
				changeMarks?.(target, view());
			},
			missed: editor.missedSpots,
			ghost
		});
	});

	/** Shows in the 3D view what the name under the pointer stands for. */
	function pointAtLabel({ x, y }: Point): void {
		clearHovered();
		if (x >= labelWidth || y < lanesTop) {
			return;
		}
		const lane = Math.floor((y - lanesTop) / laneHeight);
		if (shownMode === 'lights') {
			editor.hoveredTrack = editor.shownTracks[lane];
		}
		if (shownMode === 'elements' && lane > 0) {
			editor.elements.hoveredId = editor.elements.inTimeline[lane - 1]?.id;
		}
	}

	function clearHovered(): void {
		editor.hoveredTrack = undefined;
		editor.elements.hoveredId = undefined;
	}

	function leavePointer(): void {
		pointed = undefined;
		clearHovered();
	}

	/** Asked for when it is needed, because the song also moves on under a resting pointer. */
	function pointedSeconds(): number | undefined {
		if (pointed === undefined || pointed.x < labelWidth) {
			return undefined;
		}
		return secondsAtX(view(), pointed.x);
	}

	function pointedObject(): LevelObject | undefined {
		if (isReadOnly || shownMode === 'elements' || pointed === undefined) {
			return undefined;
		}
		return objectAt({ x: pointed.x, y: pointed.y + scrollTop });
	}

	$effect(() => {
		const shown = editor;
		shown.pointedSeconds = pointedSeconds;
		shown.pointers.add(pointedObject);
		return () => {
			shown.pointedSeconds = () => undefined;
			shown.pointers.delete(pointedObject);
		};
	});

	$effect(() => {
		void shownMode;
		untrack(clearHovered);
	});

	/** Counted from the top of all lanes. */
	function pointOf(event: MouseEvent): Point {
		const bounds = canvas.getBoundingClientRect();
		return { x: event.clientX - bounds.left, y: event.clientY - bounds.top + scrollTop };
	}

	function press(event: PointerEvent): void {
		pressedAt = pointOf(event);
		moved = false;
		onmove?.();
		const comment = commentAt(view(), comments, pressedAt);
		if (comment !== undefined && event.button === 0) {
			oncomment?.(comment);
			return;
		}
		const surroundings = {
			editor,
			view: view(),
			model,
			showArea: (next: Box | undefined) => (area = next)
		};
		let pressOn = pressTimeline;
		if (isReadOnly) {
			pressOn = pressToLook;
		}
		drag = pressOn(surroundings, pressedAt, event);
		isHolding = drag?.isHolding === true;
		canvas.setPointerCapture(event.pointerId);
	}

	function movePointer(event: PointerEvent): void {
		const point = pointOf(event);
		pointed = { x: point.x, y: point.y - scrollTop };
		if (drag === undefined) {
			pointAtLabel(point);
			isOnComment = commentAt(view(), comments, point) !== undefined;
			isOnObject = !isReadOnly && objectAt(point) !== undefined;
			return;
		}
		moved = moved || Math.hypot(point.x - pressedAt.x, point.y - pressedAt.y) > dragThreshold;
		if (moved) {
			drag.move(point);
		}
	}

	function release(event: PointerEvent): void {
		drag?.release(pointOf(event), moved);
		drag = undefined;
		isHolding = false;
	}

	function objectAt({ x, y }: Point): LevelObject | undefined {
		if (x < labelWidth) {
			return undefined;
		}
		return itemAt(view(), model, x, y)?.object;
	}

	function openMenu(event: MouseEvent): void {
		event.preventDefault();
		const point = pointOf(event);
		if (isReadOnly || point.x < labelWidth) {
			return;
		}
		const object = objectAt(point);
		let beat = editor.snapped(editor.tempo.beat(secondsAtX(view(), point.x)));
		if (object !== undefined) {
			beat = object.beat;
			editor.select(object, false);
		}
		menuPlace = { beat, object, x: event.clientX, y: event.clientY };
	}

	function beatUnder(event: DragEvent): number | undefined {
		const x = event.clientX - canvas.getBoundingClientRect().left;
		if (isReadOnly || shownMode !== 'notes' || x < labelWidth) {
			return undefined;
		}
		return Math.max(0, editor.snapped(editor.tempo.beat(secondsAtX(view(), x))));
	}

	/** The events keep coming while the pointer rests. */
	function moveOnAtEdge(event: DragEvent): void {
		const x = event.clientX - canvas.getBoundingClientRect().left;
		const now = performance.now();
		if (now - lastEdgeStep < edgeStepMilliseconds) {
			return;
		}
		if (x > width - edgePixels) {
			lastEdgeStep = now;
			editor.stepCursor(1);
		}
		if (x >= labelWidth && x < labelWidth + edgePixels && editor.cursorBeat > 0) {
			lastEdgeStep = now;
			editor.stepCursor(-1);
		}
	}

	function dragPatternOver(event: DragEvent): void {
		const dragged = patternOver(event);
		const beat = beatUnder(event);
		if (dragged === undefined || beat === undefined) {
			ghost = undefined;
			return;
		}
		if (ghost?.beat !== beat) {
			ghost = ghostOf(editor, dragged, beat);
		}
		moveOnAtEdge(event);
	}

	function dropPattern(event: DragEvent): void {
		const dragged = patternOver(event);
		const beat = beatUnder(event);
		ghost = undefined;
		if (dragged !== undefined && beat !== undefined) {
			placePattern(editor, dragged, beat);
		}
	}

	/** Browsers scroll by themselves after a press of the middle button. */
	function preventAutoscroll(event: MouseEvent): void {
		if (event.button === middleButton) {
			event.preventDefault();
		}
	}

	function pasteCopied(): void {
		const problem = editor.pasteAtCursor();
		if (problem) {
			showToast(problem, 'info');
		}
	}

	function zoomBy(factor: number): void {
		zoom = Math.min(zoomLimits[1], Math.max(zoomLimits[0], zoom * factor));
	}

	/** The wheel moves through the song; with Ctrl it zooms. Shift leaves it to scroll the lanes. */
	function wheel(event: WheelEvent): void {
		if (objectWheel.handle(editor, event, pointedObject())) {
			return;
		}
		if (event.shiftKey) {
			return;
		}
		event.preventDefault();
		if (event.ctrlKey || event.metaKey) {
			zoomBy(Math.exp(-event.deltaY / 300));
			return;
		}
		onmove?.();
		const steps = Math.sign(event.deltaY + event.deltaX);
		editor.stepCursor(steps * Math.max(1, Math.round(editor.snap / 2)));
	}

	$effect(() => {
		const options = { passive: false };
		canvas.addEventListener('wheel', wheel, options);
		return () => canvas.removeEventListener('wheel', wheel);
	});
</script>

<section
	class="relative flex h-full min-h-0 flex-col border-t border-line"
	aria-label="Timeline"
	data-tour="timeline"
>
	{#if menu === 'selection'}
		<SelectionMenu {editor} {rewriting} x={menuX} {width} />
	{:else if menu === 'cues'}
		<CueMenu elements={editor.elements} x={menuX} {width} />
	{/if}
	<div class="flex flex-wrap items-center gap-x-5 gap-y-1 bg-surface px-3 py-1.5 text-sm">
		{#if !hasFixedMode}
			<div
				role="group"
				aria-label="What the timeline edits"
				class="flex rounded-lg bg-night/60 p-0.5"
				data-tour="modes"
			>
				{#each modes as { id, label } (id)}
					<button
						type="button"
						class="menu-text h-7 cursor-pointer rounded-md px-4 pt-0.5 text-lg text-muted transition-colors hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink"
						aria-pressed={shownMode === id}
						onclick={() => onmode(id)}
					>
						{label}
					</button>
				{/each}
				{#if !isReadOnly}
					<Kbd action="switchMode" plain class="self-center px-2" />
				{/if}
			</div>
		{/if}
		<div class="flex items-center gap-1.5" data-tour="grid">
			<Select
				label="Grid"
				compact
				options={snapOptions}
				bind:value={() => String(editor.snap), (value) => (editor.snap = Number(value))}
			/>
			<Kbd action="coarserGrid" />
			<Kbd action="finerGrid" />
		</div>
		<Select
			label="Speed"
			compact
			options={speedOptions}
			bind:value={
				() => String(editor.playback.speed), (value) => editor.playback.setSpeed(Number(value))
			}
		/>
		<div role="group" aria-label="Zoom" class="flex items-center">
			<IconButton icon="minus" label="Zoom out" onclick={() => zoomBy(1 / 1.4)} />
			<IconButton icon="plus" label="Zoom in" onclick={() => zoomBy(1.4)} />
		</div>
		<IconButton
			icon="spectrogram"
			label="Spectrogram"
			aria-pressed={spectrogram.isShown}
			onclick={() => spectrogram.toggle()}
		/>
		<IconButton
			icon="repeat"
			label="Repeat the marked span"
			action="loop"
			aria-pressed={editor.loop !== undefined}
			onclick={() => editor.toggleLoop()}
		/>
		{#if shownMode === 'lights'}
			<div class="flex items-center gap-x-5" data-tour="light-rows">
				<TrackChoice {editor} />
				{#if !isReadOnly}
					<IconButton
						icon="sides"
						label="Edit left and right lights as one"
						action="tieSides"
						aria-pressed={editor.hasTiedSides}
						onclick={() => (editor.hasTiedSides = !editor.hasTiedSides)}
					/>
				{/if}
			</div>
		{/if}
		{#if !isReadOnly}
			<IconButton
				icon="select"
				label="Select certain beats"
				action="selectBeats"
				onclick={() => (editor.asked = 'range')}
				data-tour="select-beats"
			/>
			<IconButton icon="paste" label="Paste at the cursor" action="paste" onclick={pasteCopied} />
			<span class="ml-auto hidden text-muted xl:inline">
				Drag to select, right-click for more
			</span>
			<span
				class={[
					'rounded-full px-3 py-0.5 tabular-nums max-xl:ml-auto',
					editor.timelineSelection.size > 0 ? 'bg-hand-right/20 text-ink' : 'text-muted'
				]}
				data-testid="selection-count"
			>
				{editor.timelineSelection.size} selected
			</span>
		{:else}
			<span class="ml-auto hidden text-muted md:inline">Drag to mark a span</span>
		{/if}
	</div>
	<div
		class="min-h-0 grow overflow-x-hidden overflow-y-auto bg-night"
		bind:clientWidth={width}
		bind:clientHeight={availableHeight}
		onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
	>
		<div style:height="{height}px">
			<canvas
				bind:this={canvas}
				style:width="{width}px"
				style:height="{availableHeight}px"
				class={['sticky top-0 block touch-none select-none', cursor]}
				aria-label="Timeline of the level"
				onpointerdown={press}
				onmousedown={preventAutoscroll}
				onpointermove={movePointer}
				onpointerup={release}
				onpointerleave={leavePointer}
				ondragover={dragPatternOver}
				ondragleave={() => (ghost = undefined)}
				ondrop={dropPattern}
				oncontextmenu={openMenu}
			></canvas>
		</div>
	</div>
</section>

{#if menuPlace}
	<ContextMenu
		label="Timeline"
		groups={timelineMenu(editor, menuPlace, rewriting)}
		x={menuPlace.x}
		y={menuPlace.y}
		onclose={() => (menuPlace = undefined)}
	/>
{/if}
<BeatDialog {editor} />
