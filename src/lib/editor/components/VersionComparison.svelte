<!-- @component What differs between a version and the level, with ways to look at the version and go back to it. -->
<script lang="ts">
	import ArrowLeftIcon from 'phosphor-svelte/lib/ArrowLeftIcon';
	import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import { onDestroy, untrack } from 'svelte';
	import { Button, Dialog, Select, showToast } from '#lib/components/ui/index.ts';
	import type { Level } from '#lib/level/index.ts';
	import { keyOf } from '#lib/preview/levelChoice.ts';
	import LevelPreview from '#lib/preview/LevelPreview.svelte';
	import {
		compareLevels,
		countText,
		listLabels,
		type LevelChanges
	} from '#lib/versions/compare.ts';
	import { packVersion, unpackVersion } from '#lib/versions/content.ts';
	import { restored } from '#lib/versions/restore.ts';
	import type { EditorState } from '../editorState.svelte';
	import { showDifficulty } from '../sectionView';
	import {
		changeColors,
		drawChangeMarks,
		markedBeats,
		markedObjects,
		type TimelineMarks
	} from '../versions/changeMarks';
	import type { VersionKeeper } from '../versions/versionKeeper';
	import type { VersionEntry } from '../versions/versionStore';

	interface Props {
		editor: EditorState;
		keeper: VersionKeeper;
		entry: VersionEntry;
		entries: VersionEntry[];
		onmarks: (marks: TimelineMarks | undefined) => void;
		onback: () => void;
	}

	let { editor, keeper, entry, entries, onmarks, onback }: Props = $props();

	const legend = [
		['Added', changeColors.added],
		['Removed', changeColors.removed],
		['Changed', changeColors.changed]
	];

	let older = $state.raw<Level>();
	let newer = $state.raw<Level>();
	let againstKey = $state('');
	let isLooking = $state(false);
	let isBusy = $state(false);

	let againstOptions = $derived([
		{ value: '', label: 'The level as it is now' },
		...entries
			.filter((other) => other.key !== entry.key)
			.map((other) => ({ value: other.key, label: other.label }))
	]);
	let changes = $derived.by((): LevelChanges | undefined => {
		if (older === undefined || newer === undefined) return undefined;
		return compareLevels(older, newer);
	});
	let marked = $derived.by(() => {
		const key = keyOf(editor.difficulty);
		const difficulty = changes?.difficulties.find((other) => other.key === key);
		if (difficulty === undefined) return undefined;
		return markedObjects(difficulty, older as Level, newer as Level, editor.tempo);
	});
	let beats = $derived.by(() => {
		if (marked === undefined) return [];
		return markedBeats(marked);
	});
	let isSame = $derived(
		changes !== undefined && changes.details.length + changes.difficulties.length === 0
	);
	/** The version with the song and the cover of the level. */
	let playable = $derived.by(() => {
		if (older === undefined) return undefined;
		const { songFileName, coverFileName } = editor.level.info;
		const info = { ...older.info, songFileName, coverFileName };
		return { ...older, info, files: editor.level.files };
	});

	function showFailure(failure: unknown): void {
		showToast((failure as Error).message, 'error');
	}

	$effect(() => {
		older = undefined;
		entry.load().then((level) => (older = level), showFailure);
	});

	/** Read the way a version is read, so that only real differences show. */
	async function load(key: string, current: Level): Promise<Level> {
		const other = entries.find((candidate) => candidate.key === key);
		if (other !== undefined) return other.load();
		return unpackVersion(await packVersion(current));
	}

	$effect(() => {
		const key = againstKey;
		const current = editor.level;
		let isOutdated = false;
		load(key, current).then((level) => {
			if (!isOutdated) newer = level;
		}, showFailure);
		return () => {
			isOutdated = true;
		};
	});

	$effect(() => {
		const objects = marked;
		if (objects === undefined) return;
		untrack(() => onmarks((context, view) => drawChangeMarks(context, view, objects, editor)));
		return () => untrack(() => onmarks(undefined));
	});

	onDestroy(() => onmarks(undefined));

	function seek(direction: 1 | -1): void {
		const beat = editor.beat;
		const ahead = beats.filter((other) => (other - beat) * direction > 0.01);
		let next = ahead[0];
		if (direction < 0) next = ahead[ahead.length - 1];
		if (next !== undefined) editor.seekBeat(next);
	}

	function show(key: string): void {
		const index = editor.level.difficulties.findIndex((other) => keyOf(other) === key);
		if (index >= 0) showDifficulty(editor, index);
	}

	function look(): void {
		editor.playback.pause();
		isLooking = true;
	}

	/** Puts the version into the level as one edit, after keeping what there is now. */
	async function takeOver(version: Level): Promise<void> {
		await keeper.keep(editor.level, 'restore');
		const level = restored(editor.level, version);
		if (level === editor.level) {
			showToast('The level is the same as this version.', 'info');
			return;
		}
		const key = keyOf(editor.difficulty);
		editor.selection = new Set();
		editor.setLevel(level);
		const index = editor.level.difficulties.findIndex((other) => keyOf(other) === key);
		editor.difficultyIndex = Math.max(0, index);
		showToast('You are back at that version. Undo takes it back.', 'info');
		onback();
	}

	async function goBack(): Promise<void> {
		if (older === undefined) return;
		isBusy = true;
		await takeOver(older).catch(showFailure);
		isBusy = false;
	}
</script>

<Button variant="ghost" size="small" class="self-start" onclick={onback}>
	<ArrowLeftIcon weight="bold" class="size-4" aria-hidden="true" />
	All versions
</Button>
<h3 class="text-lg font-semibold">Since “{entry.label}”</h3>
<Select label="Compare with" options={againstOptions} bind:value={againstKey} />

{#if changes === undefined}
	<p class="text-muted" role="status">Comparing…</p>
{:else if isSame}
	<p class="text-muted" role="status">No differences.</p>
{:else}
	<ul class="flex gap-4 text-xs text-muted" aria-label="Colors in the timeline">
		{#each legend as [label, color] (label)}
			<li class="flex items-center gap-1.5">
				<span class="size-2.5 rounded-sm" style:background-color={color}></span>
				{label}
			</li>
		{/each}
	</ul>
	<div class="flex flex-col gap-1.5" data-testid="differences">
		{#if changes.details.length > 0}
			<section class="rounded-lg bg-night/50 px-3 py-2 text-sm">
				<h4 class="font-semibold">Level</h4>
				{#each changes.details as detail (detail)}
					<p class="break-words">{detail}</p>
				{/each}
			</section>
		{/if}
		{#each changes.difficulties as difficulty (difficulty.key)}
			<section class="rounded-lg bg-night/50 px-3 py-2 text-sm">
				<h4>
					<button
						type="button"
						class="cursor-pointer font-semibold hover:underline aria-pressed:text-hand-right"
						aria-pressed={difficulty.key === keyOf(editor.difficulty)}
						onclick={() => show(difficulty.key)}
					>
						{difficulty.label}
					</button>
					{#if difficulty.status !== 'kept'}
						<span class="text-muted">({difficulty.status})</span>
					{/if}
				</h4>
				{#each difficulty.lists as list (list.list)}
					<p>{listLabels[list.list]}: {countText(list)}</p>
				{/each}
				{#each difficulty.notes as note (note)}
					<p>{note}</p>
				{/each}
			</section>
		{/each}
	</div>
	<div class="flex gap-2">
		<Button
			variant="secondary"
			size="small"
			class="grow"
			disabled={beats.length === 0}
			onclick={() => seek(-1)}
		>
			<CaretLeftIcon weight="bold" class="size-4" aria-hidden="true" />
			Previous change
		</Button>
		<Button
			variant="secondary"
			size="small"
			class="grow"
			disabled={beats.length === 0}
			onclick={() => seek(1)}
		>
			Next change
			<CaretRightIcon weight="bold" class="size-4" aria-hidden="true" />
		</Button>
	</div>
{/if}
<div class="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
	<Button variant="secondary" size="small" disabled={playable === undefined} onclick={look}>
		Play this version
	</Button>
	<Button size="small" disabled={isBusy || older === undefined} onclick={goBack}>
		Go back to it
	</Button>
</div>

<Dialog bind:open={isLooking} title={entry.label} class="w-[min(64rem,calc(100vw-2rem))]">
	{#if isLooking && playable}
		<div class="aspect-video overflow-hidden rounded-lg">
			<LevelPreview source={playable} difficulty={keyOf(editor.difficulty)} />
		</div>
	{/if}
</Dialog>
