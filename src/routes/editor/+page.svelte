<!-- @component The editor: the start screen until a level is open, then the workspace. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { track } from '#lib/analytics/analytics.ts';
	import { reportActivity } from '#lib/components/site/reportActivity.ts';
	import { loadDraft } from '#lib/editor/draftStore.ts';
	import { listProgress, openProgress, releaseCovers } from '#lib/editor/draftSync.ts';
	import { EditorState, type LevelOrigin } from '#lib/editor/editorState.svelte.ts';
	import { loadSong, messageOf } from '#lib/editor/progressSong.ts';
	import { SharedEditing } from '#lib/editor/sharedEditing.svelte.ts';
	import { loadSharing } from '#lib/editor/sharingRequests.ts';
	import { sendUnsent } from '#lib/editor/unsentChanges.ts';
	import { publishedKey } from '#lib/editor/versions/versionStore.ts';
	import InvitationDialog from '#lib/editor/components/InvitationDialog.svelte';
	import SongRequest from '#lib/editor/components/SongRequest.svelte';
	import StartScreen from '#lib/editor/components/StartScreen.svelte';
	import WelcomeDialog from '#lib/editor/components/WelcomeDialog.svelte';
	import Workspace from '#lib/editor/components/Workspace.svelte';
	import { guidedLessonOf, guidedLevel, type GuidedLesson } from '#lib/learn/guidedLessons.ts';
	import { loadSong as loadLessonSong } from '#lib/learn/openLesson.ts';
	import { readLevel, recordIfGenerated, type Level } from '#lib/level/index.ts';
	import { withMapperName } from '#lib/level/mapperName.ts';
	import { songOf } from '#lib/preview/levelChoice.ts';
	import { newProgressId } from '#lib/shared/levelsInProgress.ts';
	import { publishedVersionsPath } from '#lib/shared/versions.ts';
	import type { PageProps } from './$types';

	interface OpenedLevel {
		level: Level;
		origin: LevelOrigin;
	}

	let { data }: PageProps = $props();

	let editor = $state.raw<EditorState>();
	let withoutSong = $state.raw<OpenedLevel>();
	let challengeSong = $state.raw<File>();
	let message = $state('');
	let loading = $state(true);
	let comparedKey = $state('');
	let itemToUse = $state.raw(untrack(() => data.itemToUse));
	let lesson = $state.raw(untrack(() => guidedLessonOf(page.url.searchParams.get('lesson'))));

	/** Also out of the address, so that a reload does not offer it again. */
	async function forgetItem(): Promise<void> {
		itemToUse = undefined;
		const parameters = new SvelteURLSearchParams(page.url.search);
		parameters.delete('stage');
		parameters.delete('pattern');
		await replaceState(resolve(`editor?${parameters.toString()}`), {});
	}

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

	/** Resolves to whether others edit the level too, in which case it is opened together with them. */
	async function openShared(id: string): Promise<boolean> {
		if (data.user === undefined) return false;
		const details = await loadSharing(id);
		if (!details?.isShared) return false;
		await sendUnsent(data.user.id).catch((failure: unknown) => console.warn(failure));
		const draft = await loadDraft(id);
		const song = (draft && songOf(draft.level)) || (await loadSong(id));
		if (song === undefined) throw new Error('The song of this level is not there any more.');
		const start = { details, userId: data.user.id, levelId: id, song };
		const sharing = await SharedEditing.open(start);
		editor?.dispose();
		const { publishedId } = details;
		editor = new EditorState(sharing.level, { progressId: id, publishedId, isKept: true });
		editor.startSharing(sharing);
		reportActivity('levelOpened');
		track('level opened in editor', { isPublished: publishedId !== '' });
		return true;
	}

	function openNew(level: Level): void {
		const named = withMapperName(level, data.user?.name);
		open(named, { progressId: newProgressId(), publishedId: '', isKept: false });
	}

	/** The song is only in this level, so it has to be saved. */
	function openWithSong(level: Level): void {
		if (withoutSong !== undefined) open(level, { ...withoutSong.origin, isKept: false });
	}

	function close(): void {
		editor?.dispose();
		editor = undefined;
		comparedKey = '';
		lesson = undefined;
	}

	/** Kept among the unfinished levels only once something in it was changed. */
	async function openLesson(opened: GuidedLesson): Promise<void> {
		const level = guidedLevel(opened, await loadLessonSong('yourTurn'));
		open(level, { progressId: newProgressId(), publishedId: '', isKept: true });
	}

	async function openUnfinished(id: string): Promise<void> {
		if (await openShared(id)) return;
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

	/** Under the name that the generator reads artist and title from. */
	async function takeChallengeSong(song: { id: string; fileName: string }): Promise<void> {
		const response = await fetch(`/api/challenges/${encodeURIComponent(song.id)}/song`);
		if (!response.ok) {
			throw new Error('The song of the challenge could not be loaded.');
		}
		challengeSong = new File([await response.blob()], song.fileName);
	}

	/** An older published version as a new unfinished level, which leaves the published one as it is. */
	async function openOldVersion(id: string, number: number): Promise<void> {
		const response = await fetch(`${publishedVersionsPath(id)}/${number}`);
		if (!response.ok) throw new Error(await messageOf(response));
		const level = await readLevel(new Uint8Array(await response.arrayBuffer()));
		const progressId = newProgressId();
		open(level, { progressId, publishedId: id, isKept: false });
		await replaceState(resolve(`editor?draft=${progressId}`), {});
	}

	/**
	 * `?level=` opens a published level, `?draft=` one that is in progress, `?challenge=` a new one from its
	 * song, `?lesson=` the practice level of a lesson. With `level`, `?version=` opens an older version of it
	 * and `?compare=` compares one with it.
	 */
	async function start(): Promise<void> {
		if (lesson) {
			await openLesson(lesson);
			return;
		}
		const { searchParams } = page.url;
		const wantsItem = searchParams.has('stage') || searchParams.has('pattern');
		if (wantsItem && itemToUse === undefined) {
			message = 'What you chose is not in the workshop any more.';
		}
		const unfinishedId = searchParams.get('draft');
		if (unfinishedId) {
			await openUnfinished(unfinishedId);
			return;
		}
		const publishedId = searchParams.get('level');
		if (!publishedId) {
			if (data.challengeSong) await takeChallengeSong(data.challengeSong);
			return;
		}
		const version = Number(searchParams.get('version'));
		if (version) {
			await openOldVersion(publishedId, version);
			return;
		}
		const compared = Number(searchParams.get('compare'));
		if (compared) comparedKey = publishedKey(compared);
		await openPublished(publishedId);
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

{#if data.inviteToken}
	<InvitationDialog token={data.inviteToken} invitation={data.invitation} />
{:else if !lesson}
	<WelcomeDialog />
{/if}

{#if loading}
	<p class="grid h-screen place-items-center text-muted" role="status">Opening the editor…</p>
{:else if editor}
	<Workspace
		{editor}
		userId={data.user?.id}
		hasHeadset={data.hasHeadset}
		offersBasicShows={data.offersBasicShows}
		{comparedKey}
		{itemToUse}
		{lesson}
		onitemdone={() => void forgetItem()}
		onclose={close}
	/>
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
		initialSong={challengeSong}
		{itemToUse}
		onopen={openNew}
	/>
{/if}
