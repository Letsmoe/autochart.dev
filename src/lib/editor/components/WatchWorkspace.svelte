<!-- @component An unfinished level for those who watch how it is made: the editor without anything that changes it. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { audibleCuts, CutSoundPlayer } from '#lib/preview/cutSounds.ts';
	import { storedCutSounds } from '#lib/preview/cutSoundStore.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import PreviewCanvas from '#lib/preview/PreviewCanvas.svelte';
	import type { CameraMode, Quality } from '#lib/preview/scene.ts';
	import { timedNotes } from '#lib/preview/timeline.ts';
	import { storedQuality, storedWorkLight } from '#lib/preview/viewOptions.ts';
	import { threadsOn, type CommentThread } from '../commentThreads';
	import type { EditorState, TimelineMode } from '../editorState.svelte';
	import { actions, type EditorCommands } from '../hotkeys/actions';
	import { Hotkeys, provideHotkeys } from '../hotkeys/hotkeys.svelte';
	import { waveformOf } from '../media';
	import { sectionsOf } from '../sections';
	import { keepUpWith, showThread } from '../sectionView';
	import type { Watching } from '../watching.svelte';
	import CommentPanel from './CommentPanel.svelte';
	import SharingEnd from './SharingEnd.svelte';
	import Timeline from './Timeline.svelte';
	import ViewMenu from './ViewMenu.svelte';
	import WatchHeader from './WatchHeader.svelte';

	interface Props {
		editor: EditorState;
		watching: Watching;
		openLevelId: string;
		owner: { id: string; name: string };
		/** Undefined without an account. */
		userId: string | undefined;
		mayDeleteAll: boolean;
	}

	let { editor, watching, openLevelId, owner, userId, mayDeleteAll }: Props = $props();

	/** Pixels of the wheel for one line of the grid. */
	const scrollPerStep = 60;
	const songActionIds = new Set(
		actions.filter(({ group }) => group === 'Song').map(({ id }) => id)
	);
	const cutSounds = new CutSoundPlayer();
	const hotkeys = provideHotkeys(new Hotkeys());

	let cutVolume = $state('0.25');
	let peaks = $state.raw<Float32Array>();
	let cameraMode = $state('player');
	let quality = $state('medium');
	let workLight = $state(true);
	let scrolled = 0;

	let song = $derived(songOf(editor.level));
	let sections = $derived(sectionsOf(editor.level));
	let cuts = $derived(audibleCuts(timedNotes(editor.difficulty.beatmap.notes, editor.tempo)));

	onMount(() => {
		quality = storedQuality();
		workLight = storedWorkLight();
		cutVolume = localStorage.getItem('cut-volume') || '0.25';
		return () => cutSounds.dispose();
	});

	$effect(() => {
		const { followed } = watching;
		if (followed !== undefined) untrack(() => keepUpWith(editor, followed));
	});

	$effect(() => {
		if (!editor.playback.playing) return;
		storedCutSounds()
			.then((files) => cutSounds.use(files))
			.catch((failure: unknown) => console.error(failure));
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
		if (song === undefined) return;
		waveformOf(song).then(
			(next) => (peaks = next),
			() => (peaks = undefined)
		);
	});

	function goOwnWay(): void {
		watching.followedClient = '';
	}

	function showMode(mode: TimelineMode): void {
		editor.elements.active = mode === 'elements';
		if (mode !== 'elements') editor.mode = mode;
	}

	function openComment(thread: CommentThread): void {
		goOwnWay();
		showThread(editor, watching.comments, thread);
	}

	function keydown(event: KeyboardEvent): void {
		const secondsBefore = editor.playback.seconds;
		const wasPlaying = editor.playback.playing;
		// The actions of the song need nothing else
		hotkeys.handle(event, { editor } as EditorCommands, (actionId) => songActionIds.has(actionId));
		const hasMoved = editor.playback.seconds !== secondsBefore;
		if (hasMoved || editor.playback.playing !== wasPlaying || event.code === 'Space') goOwnWay();
	}

	/** Away from the visitor is forward in the song. The free camera zooms instead. */
	function scroll(event: WheelEvent): void {
		if (cameraMode !== 'player') return;
		event.preventDefault();
		scrolled -= event.deltaY;
		const steps = Math.trunc(scrolled / scrollPerStep);
		if (steps === 0) return;
		scrolled -= steps * scrollPerStep;
		goOwnWay();
		editor.stepCursor(steps);
	}
</script>

<svelte:window onkeydown={keydown} ononline={() => watching.hurry()} />

<!-- The page of a level that is finished leads to the finished one -->
<SharingEnd
	title="Watching"
	message={watching.endedMessage}
	onclose={() => window.location.reload()}
/>

<div class="flex h-screen min-h-160 flex-col">
	<WatchHeader {editor} {watching} {openLevelId} {owner} onmove={goOwnWay} />
	<div class="flex min-h-0 grow flex-col md:flex-row">
		<div class="relative min-h-60 grow" onwheel={scroll}>
			<PreviewCanvas
				content={editor.content}
				{song}
				seconds={editor.playback.seconds}
				playing={editor.playback.playing}
				cameraMode={cameraMode as CameraMode}
				quality={quality as Quality}
				editing={cameraMode === 'player' && !editor.playback.playing}
				workLight={workLight && !editor.playback.playing}
			/>
			<ViewMenu bind:cutVolume bind:cameraMode bind:quality bind:workLight />
		</div>
		<aside
			class="w-full shrink-0 overflow-y-auto border-l border-line bg-surface p-3 max-md:max-h-60 md:w-96"
			aria-labelledby="comments-heading"
		>
			<h2 id="comments-heading" class="mb-3 text-2xl">Comments</h2>
			<CommentPanel
				{editor}
				comments={watching.comments}
				{userId}
				isMapper={false}
				{mayDeleteAll}
				{openLevelId}
				onmove={goOwnWay}
			/>
		</aside>
	</div>
	<div class="relative h-[max(30vh,12rem)] shrink-0">
		<Timeline
			isReadOnly
			{editor}
			{peaks}
			{sections}
			onmode={showMode}
			comments={threadsOn(editor.difficulty, watching.comments.threads)}
			chosenCommentId={watching.comments.chosenId}
			oncomment={openComment}
			onmove={goOwnWay}
		/>
	</div>
</div>
