<!-- @component The bar above the editor: the level on the left, playback in the middle, what to do with it on the right. -->
<script lang="ts">
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import CheckCircleIcon from 'phosphor-svelte/lib/CheckCircleIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import Logo from '#lib/components/site/Logo.svelte';
	import { Button, Select } from '#lib/components/ui/index.ts';
	import { labelOf, timeText } from '#lib/preview/levelChoice.ts';
	import { handmadeShare, handmadeShareNeeded } from '#lib/level/index.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { SaveStatus } from '../progressSaver.svelte';
	import type { SharingStatus } from '../sharedEditing.svelte';
	import type { SyncSummary } from '../syncSummary';
	import IconButton from './IconButton.svelte';
	import Kbd from './Kbd.svelte';
	import PresentPeople from './PresentPeople.svelte';

	interface Props {
		editor: EditorState;
		status: SaveStatus | SharingStatus;
		onclose: () => void;
		onhelp: () => void;
		/** Shows the tours to choose from. */
		ontours: () => void;
		onpeople: () => void;
		onheadset: () => void;
		/** Undefined without a linked headset. */
		headsetSummary: SyncSummary | undefined;
		ondownload: () => void;
		onpublish: () => void;
	}

	const statusTexts: Record<SaveStatus | SharingStatus, string> = {
		unchanged: 'Not changed yet',
		saving: 'Saving…',
		browser: 'Saved in this browser',
		account: 'Saved in your account',
		saved: 'Saved',
		offline: 'No connection, saved in this browser'
	};

	let {
		editor,
		status,
		onclose,
		onhelp,
		ontours,
		onpeople,
		onheadset,
		headsetSummary,
		ondownload,
		onpublish
	}: Props = $props();

	let songName = $derived(editor.level.info.songName || 'Untitled');
	let difficultyOptions = $derived(
		editor.level.difficulties.map((difficulty, index) => ({
			value: String(index),
			label: labelOf(difficulty)
		}))
	);
	let handmade = $derived(handmadeShare(editor.level));
	let viewerCount = $derived.by(() => {
		const { sharing } = editor;
		if (sharing?.details.viewing === undefined) return undefined;
		if (sharing.details.viewing.audience === 'nobody') return undefined;
		return sharing.viewerCount;
	});
	let beat = $derived(editor.tempo.beat(editor.playback.seconds).toFixed(2));

	function chooseDifficulty(value: string): void {
		editor.difficultyIndex = Number(value);
		editor.selection = new Set();
	}
</script>

<header
	class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
>
	<div class="flex min-w-0 items-center gap-3">
		<IconButton icon="close" label="Close" onclick={onclose} />
		<Logo class="hidden h-7 shrink-0 xl:block" />
		<div class="min-w-0">
			<h1 class="truncate pr-1 text-xl leading-tight" title={songName}>{songName}</h1>
			<p class="flex h-4 gap-2 text-xs whitespace-nowrap text-muted">
				<span>{statusTexts[status]}</span>
				{#if handmade < 1}
					<span
						class={['truncate', handmade < handmadeShareNeeded && 'text-hand-right']}
						title="How many of the notes, bombs and walls you placed, changed or removed. Below {wholePercent(
							handmadeShareNeeded
						)}%, the level is published with the label “AI Generated”."
					>
						{wholePercent(handmade)}% by hand
					</span>
				{/if}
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

	<div class="flex items-center gap-1.5" data-tour="playback">
		<IconButton
			icon="undo"
			label="Undo"
			action="undo"
			disabled={!editor.canUndo}
			onclick={() => editor.undo()}
		/>
		<IconButton
			icon="redo"
			label="Redo"
			action="redo"
			disabled={!editor.canRedo}
			onclick={() => editor.redo()}
		/>
		<IconButton
			icon={editor.playback.playing ? 'pause' : 'play'}
			label={editor.playback.playing ? 'Pause' : 'Play'}
			action="play"
			main
			onclick={() => editor.playback.toggle()}
		/>
		<p class="ml-2 w-32 leading-tight tabular-nums" data-testid="position">
			<span class="font-semibold">{timeText(editor.playback.seconds)}</span>
			<span class="text-sm text-muted">/ {timeText(editor.playback.durationSeconds)}</span>
			<button
				type="button"
				class="block cursor-pointer text-xs text-muted hover:text-ink"
				title="Go to a beat"
				onclick={() => (editor.asked = 'beat')}
			>
				Beat {beat}
				<Kbd action="toBeat" plain />
			</button>
		</p>
	</div>

	<div class="ml-auto flex items-center gap-2">
		<PresentPeople {editor} />
		{#if viewerCount !== undefined}
			<span class="flex items-center text-sm tabular-nums">
				<IconButton icon="viewers" label="{viewerCount} watching" onclick={onpeople} />
				{viewerCount}
			</span>
		{/if}
		<IconButton icon="people" label="Edit together" onclick={onpeople} data-tour="people" />
		<IconButton icon="tours" label="Tutorial" onclick={ontours} data-tour="tours" />
		<IconButton
			icon="keyboard"
			label="Hotkeys"
			action="help"
			onclick={onhelp}
			data-tour="hotkeys"
		/>
		{#if !editor.sharing || editor.sharing.isOwner}
			<Button
				size="small"
				variant="secondary"
				onclick={onheadset}
				title={headsetSummary?.text || 'Play in your headset'}
				data-tour="headset"
			>
				<VirtualRealityIcon weight="bold" class="size-5" aria-hidden="true" />
				<span class="max-xl:sr-only">Headset</span>
				{#if headsetSummary?.isCurrent}
					<CheckCircleIcon
						weight="fill"
						class="size-4 text-hand-right max-xl:-mt-4 max-xl:-ml-5"
						aria-hidden="true"
					/>
				{:else if headsetSummary}
					<ArrowsClockwiseIcon
						weight="bold"
						class="size-4 text-muted max-xl:-mt-4 max-xl:-ml-5"
						aria-hidden="true"
					/>
				{/if}
			</Button>
		{/if}
		<Button size="small" variant="secondary" onclick={ondownload} data-tour="download">
			Download <Kbd action="download" />
		</Button>
		{#if !editor.sharing || editor.sharing.isOwner}
			<Button size="small" onclick={onpublish} data-tour="publish">Publish</Button>
		{/if}
	</div>
</header>
