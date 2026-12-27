<!-- @component The editor: the start screen until a level is open, then the workspace. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { track } from '#lib/analytics/analytics.ts';
	import { reportActivity } from '#lib/components/site/reportActivity.ts';
	import { listProgress, openProgress, releaseCovers } from '#lib/editor/draftSync.ts';
	import { EditorState, type LevelOrigin } from '#lib/editor/editorState.svelte.ts';
	import SongRequest from '#lib/editor/components/SongRequest.svelte';
	import StartScreen from '#lib/editor/components/StartScreen.svelte';
	import WelcomeDialog from '#lib/editor/components/WelcomeDialog.svelte';
	import Workspace from '#lib/editor/components/Workspace.svelte';
	import { readLevel, recordIfGenerated, type Level } from '#lib/level/index.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import { newProgressId } from '#lib/shared/levelsInProgress.ts';
	import type { PageProps } from './$types';

	interface OpenedLevel {
		level: Level;
		origin: LevelOrigin;
	}

	let { data }: PageProps = $props();

	let editor = $state.raw<EditorState>();
	let withoutSong = $state.raw<OpenedLevel>();
	let message = $state('');
	let loading = $state(true);

	function open(level: Level, origin: LevelOrigin): void {
		if (songOf(level) === undefined) {
			withoutSong = { level, origin };
			return;
		}
		withoutSong = undefined;
		editor?.dispose();
		editor = new EditorState(recordIfGenerated(level), origin);
		reportActivity('levelOpened');
		track('level opened in editor', { isPublished: origin.publishedId !== '' });
	}

	function openNew(level: Level): void {
		open(level, { progressId: newProgressId(), publishedId: '', isKept: false });
	}

	/** The song is only in this level, so it has to be saved. */
	function openWithSong(level: Level): void {
		if (withoutSong !== undefined) open(level, { ...withoutSong.origin, isKept: false });
	}

	function close(): void {
		editor?.dispose();
		editor = undefined;
	}

	async function openUnfinished(id: string): Promise<void> {
		const { level, publishedId } = await openProgress(id);
		open(level, { progressId: id, publishedId, isKept: true });
	}

	/** A published level, or the visitor's unfinished changes to it if there are any. */
	async function openPublished(id: string): Promise<void> {
		const { levels } = await listProgress();
		releaseCovers(levels);
		const unfinished = levels.find((level) => level.publishedId === id);
		if (unfinished !== undefined) {
			await openUnfinished(unfinished.id);
			return;
		}
		const response = await fetch(`/api/levels/${encodeURIComponent(id)}/archive`);
		if (response.status === 410) {
			throw new Error('The files of this level were deleted after a copyright notice.');
		}
		if (!response.ok) {
			throw new Error('This level could not be loaded.');
		}
		const level = await readLevel(new Uint8Array(await response.arrayBuffer()));
		open(level, { progressId: newProgressId(), publishedId: id, isKept: true });
	}

	/** `?level=` opens a published level, `?draft=` one that is in progress. */
	async function start(): Promise<void> {
		const { searchParams } = page.url;
		const unfinishedId = searchParams.get('draft');
		if (unfinishedId) {
			await openUnfinished(unfinishedId);
			return;
		}
		const publishedId = searchParams.get('level');
		if (publishedId) await openPublished(publishedId);
	}

	onMount(() => {
		start()
			.catch((failure: unknown) => (message = (failure as Error).message))
			.finally(() => (loading = false));
		return () => editor?.dispose();
	});
</script>

<svelte:head>
	<title>Editor · AutoChart</title>
</svelte:head>

<WelcomeDialog />

{#if loading}
	<p class="grid h-screen place-items-center text-muted" role="status">Opening the editor…</p>
{:else if editor}
	<Workspace {editor} offersBasicShows={data.offersBasicShows} onclose={close} />
{:else if withoutSong}
	<SongRequest
		level={withoutSong.level}
		onready={openWithSong}
		oncancel={() => (withoutSong = undefined)}
	/>
{:else}
	<StartScreen
		{message}
		isSignedIn={data.user !== undefined}
		published={data.published}
		onopen={openNew}
	/>
{/if}
