<!-- @component The bar above an unfinished level for those who watch: what it is, playback, and whom to follow. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button, Select } from '#lib/components/ui/index.ts';
	import { labelOf, timeText } from '#lib/preview/levelChoice.ts';
	import type { WatchedPerson } from '#lib/shared/openLevels.ts';
	import type { EditorState } from '../editorState.svelte';
	import { colorOf } from '../presence';
	import { showDifficulty } from '../sectionView';
	import type { Watching } from '../watching.svelte';
	import IconButton from './IconButton.svelte';

	interface Props {
		editor: EditorState;
		watching: Watching;
		openLevelId: string;
		owner: { id: string; name: string };
		/** Called when the visitor goes their own way. */
		onmove: () => void;
	}

	let { editor, watching, openLevelId, owner, onmove }: Props = $props();

	let songName = $derived(editor.level.info.songName || 'Untitled');
	let difficultyOptions = $derived(
		editor.level.difficulties.map((difficulty, index) => ({
			value: String(index),
			label: labelOf(difficulty)
		}))
	);

	function chooseDifficulty(value: string): void {
		onmove();
		showDifficulty(editor, Number(value));
	}

	function toggle(): void {
		onmove();
		editor.playback.toggle();
	}

	function toggleFollowing({ client }: WatchedPerson): void {
		if (watching.followedClient === client) {
			watching.followedClient = '';
			return;
		}
		watching.followedClient = client;
	}
</script>

<header
	class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
>
	<div class="flex min-w-0 items-center gap-3">
		<IconButton
			icon="close"
			label="Close"
			onclick={() => goto(resolve('browse?state=unfinished'))}
		/>
		<div class="min-w-0">
			<h1 class="truncate pr-1 text-xl leading-tight" title={songName}>{songName}</h1>
			<p class="flex gap-2 text-xs whitespace-nowrap text-muted">
				<span class="font-semibold text-hand-left">Unfinished</span>
				<a href={resolve(`users/${owner.id}`)} class="truncate hover:text-ink">{owner.name}</a>
				{#if !watching.isConnected}<span role="status">Connecting…</span>{/if}
			</p>
		</div>
		<Select
			label="Difficulty"
			compact
			hiddenLabel
			class="shrink-0"
			options={difficultyOptions}
			bind:value={
				() => String(editor.level.difficulties.indexOf(editor.difficulty)), chooseDifficulty
			}
		/>
	</div>

	<div class="flex items-center gap-1.5">
		<IconButton
			icon={editor.playback.playing ? 'pause' : 'play'}
			label={editor.playback.playing ? 'Pause' : 'Play'}
			action="play"
			main
			onclick={toggle}
		/>
		<p class="ml-2 w-32 leading-tight tabular-nums" data-testid="position">
			<span class="font-semibold">{timeText(editor.playback.seconds)}</span>
			<span class="text-sm text-muted">/ {timeText(editor.playback.durationSeconds)}</span>
		</p>
	</div>

	<div class="ml-auto flex items-center gap-3">
		{#if watching.people.length > 0}
			<ul class="flex flex-wrap items-center gap-1.5" aria-label="Editing now">
				{#each watching.people as person (person.client)}
					{const isFollowed = $derived(person.client === watching.followedClient)}
					<li>
						<button
							type="button"
							class={[
								'menu-text glow press flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 pt-0.5 text-base',
								isFollowed ? 'lit border-transparent' : 'border-line'
							]}
							aria-pressed={isFollowed}
							onclick={() => toggleFollowing(person)}
						>
							<span class="-mt-0.5 size-2.5 rounded-full" style:background-color={colorOf(person)}
							></span>
							{isFollowed ? 'Following' : 'Follow'}
							{person.name}
						</button>
					</li>
				{/each}
			</ul>
		{:else if watching.isConnected}
			<p class="text-sm text-muted">Nobody is editing right now.</p>
		{/if}
		<Button size="small" variant="ghost" href={resolve(`watch/${openLevelId}/report`)}>
			Report
		</Button>
	</div>
</header>
