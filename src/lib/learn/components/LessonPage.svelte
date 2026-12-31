<!-- @component The window of a lesson, with its way back and the two steps: watch, then build. -->
<script lang="ts">
	import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';
	import { onMount, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import type { EditorState } from '#lib/editor/editorState.svelte.ts';
	import { lessons } from '../lessons/index.ts';
	import { loadSong, openLesson } from '../openLesson.ts';
	import { markDone } from '../progress.ts';
	import LessonStage from './LessonStage.svelte';
	import PlayControls from './PlayControls.svelte';
	import LessonWorkspace from './LessonWorkspace.svelte';

	let { lessonId }: { lessonId: string } = $props();

	/** The page is rebuilt for every lesson, so neither changes. */
	const index = untrack(() => lessons.findIndex((lesson) => lesson.id === lessonId));
	const lesson = lessons[index];
	const next = lessons[index + 1];

	let clip = $state.raw<EditorState>();
	let build = $state.raw<EditorState>();
	let isBuilding = $state(false);
	let message = $state('');

	let nextHref = $derived.by(() => {
		if (next === undefined) {
			return `${resolve('/(site)/learn')}#in-the-editor`;
		}
		return resolve('/learn/[lesson]', { lesson: next.id });
	});
	let nextLabel = $derived.by(() => {
		if (next === undefined) {
			return 'More lessons';
		}
		return 'Next lesson';
	});

	async function open(): Promise<void> {
		const audio = await loadSong(lesson.song);
		build = openLesson(lesson, audio, lesson.start());
		clip = openLesson(lesson, audio, lesson.example());
		void clip.playback.autoplay();
	}

	onMount(() => {
		open().catch((failure: unknown) => (message = (failure as Error).message));
		return () => {
			clip?.dispose();
			build?.dispose();
		};
	});

	function startBuilding(): void {
		clip?.playback.pause();
		isBuilding = true;
	}

	function watchClip(): void {
		build?.playback.pause();
		isBuilding = false;
		clip?.playback.seek(0);
		void clip?.playback.autoplay();
	}
</script>

<svelte:head>
	<title>{lesson.title} · Learn mapping · AutoChart</title>
</svelte:head>

<p class="grid h-dvh place-items-center p-6 text-center md:hidden">
	Lessons need a computer with a mouse and keyboard.
</p>

<div class="flex h-dvh min-h-150 flex-col max-md:hidden">
	<header class="flex items-center gap-3 border-b border-line bg-surface px-3 py-2">
		<a
			href={resolve('/(site)/learn')}
			aria-label="All lessons"
			class="grid size-9 place-items-center rounded-full bg-raised/80 hover:bg-hand-right hover:text-night"
		>
			<CaretLeftIcon weight="bold" class="size-5" aria-hidden="true" />
		</a>
		<h1 class="pt-1 text-2xl">{lesson.title}</h1>
		<p class="text-sm text-muted">Lesson {index + 1} of {lessons.length}</p>
		{#if isBuilding && build}
			<PlayControls editor={build} />
			<button type="button" class="cursor-pointer text-sm underline" onclick={watchClip}>
				Watch the clip
			</button>
		{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
		<a href={nextHref} class="ml-auto text-sm" data-sveltekit-reload>Skip this lesson</a>
	</header>
	{#if message}
		<p class="m-4" role="alert">{message}</p>
	{:else if isBuilding && build}
		<LessonWorkspace
			editor={build}
			{lesson}
			{nextHref}
			{nextLabel}
			onpassed={() => markDone(localStorage, lesson.id)}
		/>
	{:else if clip}
		<div class="relative flex min-h-0 grow flex-col">
			<LessonStage editor={clip} class="grow" />
			<div class="flex items-center gap-4 border-t border-line bg-surface px-5 py-4">
				<div class="mr-auto max-w-[75ch]">
					<p class="text-lg leading-snug">{lesson.about}</p>
					<p class="mt-2 text-muted">{lesson.clip}</p>
				</div>
				<Button
					variant="secondary"
					onclick={() => {
						clip?.playback.seek(0);
						void clip?.playback.autoplay();
					}}
				>
					Play the clip
				</Button>
				<Button onclick={startBuilding}>Your turn</Button>
			</div>
		</div>
	{:else}
		<p class="m-auto text-muted" role="status">Loading the lesson…</p>
	{/if}
</div>
