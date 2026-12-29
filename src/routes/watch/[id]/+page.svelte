<!-- @component Watching an unfinished level while others edit it. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import WatchWorkspace from '#lib/editor/components/WatchWorkspace.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { EditorState } from '#lib/editor/editorState.svelte.ts';
	import { messageOf } from '#lib/editor/progressSong.ts';
	import { Watching } from '#lib/editor/watching.svelte.ts';
	import { openLevelPath } from '#lib/shared/openLevels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let editor = $state.raw<EditorState>();
	let message = $state('');
	let hasLeft = false;

	async function loadSong(id: string): Promise<Uint8Array> {
		const response = await fetch(`${openLevelPath(id)}/song`);
		if (!response.ok) throw new Error(await messageOf(response));
		return new Uint8Array(await response.arrayBuffer());
	}

	async function start(id: string): Promise<void> {
		const watching = await Watching.open(id, await loadSong(id));
		if (hasLeft) {
			watching.stop();
			return;
		}
		editor = new EditorState(watching.level, { progressId: '', publishedId: '', isKept: true });
		editor.startWatching(watching);
	}

	onMount(() => {
		start(data.level.id).catch((failure: unknown) => (message = (failure as Error).message));
		return () => {
			hasLeft = true;
			editor?.dispose();
		};
	});
</script>

<svelte:head>
	<title>{data.level.title} · AutoChart</title>
</svelte:head>

{#if editor?.watching}
	<WatchWorkspace
		{editor}
		watching={editor.watching}
		openLevelId={data.level.id}
		owner={data.level.owner}
		userId={data.user?.id}
		mayDeleteAll={data.mayDeleteComments}
	/>
{:else if message}
	<div class="grid h-screen place-content-center justify-items-center gap-4 px-4 text-center">
		<p role="alert">{message}</p>
		<Button href="/browse?state=unfinished">Unfinished levels</Button>
	</div>
{:else}
	<p class="grid h-screen place-items-center text-muted" role="status">Opening the level…</p>
{/if}
