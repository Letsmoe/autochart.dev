<!-- @component The editor narrowed to one lesson: the 3D view, its few tools, the timeline and the check. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import LightColors from '#lib/editor/components/LightColors.svelte';
	import LightLook from '#lib/editor/components/LightLook.svelte';
	import NotePanel from '#lib/editor/components/NotePanel.svelte';
	import Timeline from '#lib/editor/components/Timeline.svelte';
	import type { EditorState } from '#lib/editor/editorState.svelte.ts';
	import { Hotkeys, provideHotkeys } from '#lib/editor/hotkeys/hotkeys.svelte.ts';
	import { waveformOf } from '#lib/editor/media.ts';
	import { Rewriting } from '#lib/editor/rewriting.svelte.ts';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import type { Lesson } from '../lessons/lesson.ts';
	import { songs } from '../songs.ts';
	import BeatStrip from './BeatStrip.svelte';
	import CheckPanel from './CheckPanel.svelte';
	import LessonStage from './LessonStage.svelte';
	import { isOfferedIn } from './offeredActions.ts';

	interface Props {
		editor: EditorState;
		lesson: Lesson;
		nextHref: string;
		nextLabel: string;
		onpassed: () => void;
	}

	let { editor, lesson, nextHref, nextLabel, onpassed }: Props = $props();

	/** Where the count-in ends. */
	const firstBeat = 4;

	const hotkeys = provideHotkeys(new Hotkeys());
	/** Only for the hotkeys' sake; its actions are not offered. */
	const rewriting = untrack(() => new Rewriting(editor));

	let peaks = $state.raw<Float32Array>();
	let isPlaced = false;

	onMount(() => {
		const song = songOf(editor.level);
		if (song !== undefined) {
			waveformOf(song).then(
				(next) => (peaks = next),
				() => (peaks = undefined)
			);
		}
	});

	$effect(() => {
		if (!isPlaced && editor.playback.durationSeconds > 0) {
			isPlaced = true;
			untrack(() => editor.seekBeat(firstBeat));
		}
	});

	function watch(): void {
		editor.selection = new Set();
		editor.playback.pause();
		editor.seekBeat(firstBeat - 2);
		editor.playback.toggle();
	}

	function join(problem: string): void {
		if (problem) {
			showToast(problem, 'info');
		}
	}

	function keydown(event: KeyboardEvent): void {
		const commands = {
			editor,
			rewriting,
			download: () => {},
			showHelp: () => {},
			showPalette: () => {},
			showChosen: () => {}
		};
		hotkeys.handle(event, commands, (actionId) => isOfferedIn(lesson, actionId));
	}
</script>

<svelte:window onkeydown={keydown} />

<div class="flex min-h-0 grow">
	<div class="flex min-w-0 grow flex-col">
		<LessonStage {editor} hasGrid={lesson.mode === 'notes'} class="grow" />
		<BeatStrip {editor} song={songs[lesson.song]} />
		<div class="h-[clamp(13rem,34vh,19rem)] shrink-0">
			<Timeline {editor} {peaks} sections={[]} hasFixedMode onmode={() => {}} />
		</div>
	</div>
	<aside class="flex w-88 shrink-0 flex-col border-l border-line bg-surface">
		<div class="flex min-h-24 grow flex-col gap-3 overflow-y-auto p-3">
			<p class="text-lg leading-snug">{lesson.task}</p>
			<ul class="text-sm text-muted">
				{#each lesson.controls as control (control)}
					<li>{control}</li>
				{/each}
			</ul>
			{#if lesson.joins}
				<div class="flex flex-wrap gap-2">
					<Button size="small" variant="secondary" onclick={() => join(editor.addArc())}>
						Join with an arc
					</Button>
					<Button size="small" variant="secondary" onclick={() => join(editor.addChain())}>
						Make a chain
					</Button>
				</div>
			{/if}
			{#if lesson.mode === 'lights'}
				<LightColors {editor} value={editor.brush.color} />
				<LightLook {editor} look={editor.brush} />
			{:else}
				<NotePanel
					{editor}
					toolIds={lesson.tools}
					hasDirections={lesson.hasDirections}
					hasHelp={false}
				/>
			{/if}
		</div>
		<div class="max-h-3/5 shrink-0 overflow-y-auto px-3 pb-3">
			<CheckPanel {editor} {lesson} {nextHref} {nextLabel} {onpassed} onwatch={watch} />
		</div>
	</aside>
</div>
