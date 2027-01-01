<!-- @component The 3D view of a lesson with its cut sounds: a grid to work on, sabers while it plays. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import NoteGrid from '#lib/editor/components/NoteGrid.svelte';
	import type { EditorState } from '#lib/editor/editorState.svelte.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import { audibleCuts, CutSoundPlayer } from '#lib/preview/cutSounds.ts';
	import { storedCutSounds } from '#lib/preview/cutSoundStore.ts';
	import type { CellBox } from '#lib/preview/gridProjection.ts';
	import PreviewCanvas from '#lib/preview/PreviewCanvas.svelte';
	import { timedNotes } from '#lib/preview/timeline.ts';
	import { storedQuality } from '#lib/preview/viewOptions.ts';
	import type { Quality } from '#lib/preview/scene.ts';

	interface Props {
		editor: EditorState;
		/** Lays the grid over the view while the song is paused. */
		hasGrid?: boolean;
		class?: string;
	}

	let { editor, hasGrid = false, class: extraClass }: Props = $props();

	const cutVolume = 0.25;
	const cutSounds = new CutSoundPlayer();

	let cells = $state.raw<CellBox[]>([]);
	let quality = $state('medium');
	let placing = $derived(hasGrid && !editor.playback.playing);
	let song = $derived(songOf(editor.level));
	let cuts = $derived(audibleCuts(timedNotes(editor.difficulty.beatmap.notes, editor.tempo)));

	onMount(() => {
		quality = storedQuality();
		return () => cutSounds.dispose();
	});

	$effect(() => {
		if (editor.playback.playing) {
			storedCutSounds()
				.then((files) => cutSounds.use(files))
				.catch((failure: unknown) => console.error(failure));
		}
	});

	$effect(() => {
		const { playing, seconds, speed } = editor.playback;
		if (!playing) {
			cutSounds.stop();
			return;
		}
		cutSounds.follow(cuts, seconds, speed, cutVolume);
	});
</script>

<div class={['relative min-h-0', extraClass]}>
	<PreviewCanvas
		content={editor.content}
		{song}
		seconds={editor.playback.seconds}
		playing={editor.playback.playing}
		cameraMode="player"
		chosen={editor.selection}
		quality={quality as Quality}
		editing={placing}
		workLight={!editor.playback.playing && editor.mode === 'notes'}
		oncells={(next: CellBox[]) => (cells = next)}
	/>
	{#if placing}
		<NoteGrid {editor} {cells} />
	{/if}
</div>
