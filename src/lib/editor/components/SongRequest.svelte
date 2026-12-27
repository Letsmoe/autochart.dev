<!-- @component Asks for the visitor's own copy of the song of a level that came without one. -->
<script lang="ts">
	import ArrowLeftIcon from 'phosphor-svelte/lib/ArrowLeftIcon';
	import MusicNotesIcon from 'phosphor-svelte/lib/MusicNotesIcon';
	import { onDestroy } from 'svelte';
	import type { Level } from '#lib/level/index.ts';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import { withSong } from '../ownSong';
	import { GenerationTask } from '../task.svelte';
	import EditorFrame from './EditorFrame.svelte';
	import GenerationProgress from './GenerationProgress.svelte';

	interface Props {
		level: Level;
		onready: (level: Level) => void;
		oncancel: () => void;
	}

	let { level, onready, oncancel }: Props = $props();

	const task = new GenerationTask('song');
	let picker = $state.raw<HTMLInputElement>();
	let names = $derived([level.info.songName, level.info.songAuthorName].filter(Boolean));

	async function choose(event: Event): Promise<void> {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (file === undefined) return;
		const complete = await task.run((hooks) => withSong(level, file, hooks));
		if (complete !== undefined) onready(complete);
	}

	onDestroy(() => task.cancel());
</script>

<EditorFrame title="Add the song">
	<div
		class="room fills m-auto grid w-full max-w-5xl grid-cols-1 items-start gap-5 [--eye-height:42%] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] fit:items-center"
	>
		<section class="lean-left panel flex flex-col gap-3" aria-label="About the song">
			<p class="menu-text text-3xl break-words">{names.join(' by ') || 'Your level'}</p>
			<p>This level comes without its song. Choose your own copy; only you get to hear it.</p>
			<p class="text-sm text-muted">
				Take the same recording: in another version the notes will not sit on the music.
			</p>
		</section>

		{#if task.progress}
			<section class="panel" aria-label="Getting the song ready">
				<GenerationProgress large progress={task.progress} oncancel={() => task.cancel()} />
			</section>
		{:else}
			<div class="grid gap-3">
				<input
					bind:this={picker}
					type="file"
					class="hidden"
					accept="audio/*,.egg,.ogg,.opus,.flac"
					aria-label="Song file"
					onchange={choose}
				/>
				<MenuTile
					icon={MusicNotesIcon}
					label="Choose the song"
					color="red"
					onclick={() => picker?.click()}
				/>
				<MenuTile icon={ArrowLeftIcon} label="Not now" color="blue" small onclick={oncancel} />
				{#if task.error}
					<p class="panel text-hand-left" role="alert">{task.error}</p>
				{/if}
			</div>
		{/if}
	</div>
</EditorFrame>
