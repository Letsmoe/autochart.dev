<!-- @component Has a first light show generated, for the whole song or the marked span. -->
<script lang="ts">
	import SparkleIcon from 'phosphor-svelte/lib/SparkleIcon';
	import { showThemeIds, themeLabel } from '#lib/choreography/index.ts';
	import { Button, Select, showToast, Slider } from '#lib/components/ui/index.ts';
	import type { BasicShows, ShowPart } from '../basicShows.svelte';
	import type { EditorState } from '../editorState.svelte';
	import GenerationProgress from './GenerationProgress.svelte';

	interface Props {
		editor: EditorState;
		shows: BasicShows;
	}

	let { editor, shows }: Props = $props();

	const themeOptions = [
		{ value: '', label: 'Surprise me' },
		...showThemeIds.map((id) => ({ value: id, label: themeLabel(id) }))
	];
	const amountNames = ['Very little', 'Little', 'Some', 'Much', 'Very much'];

	let song = $derived.by(() => {
		if (shows.hasWritten) return 'Another one';
		return 'Generate for the whole song';
	});

	function amountName(amount: number): string {
		return amountNames[Math.round(amount * (amountNames.length - 1))];
	}

	async function write(part: ShowPart): Promise<void> {
		if (await shows.write(part)) {
			showToast('The show is ready. Change whatever you like, or undo it.', 'info');
		}
	}
</script>

<section
	aria-label="Basic show"
	class="flex flex-col gap-3 rounded-lg border border-line px-3 py-3"
	data-tour="basic-show"
>
	<div>
		<h3 class="flex items-center gap-2 font-semibold">
			<SparkleIcon weight="fill" class="size-4 text-hand-right" aria-hidden="true" />
			Basic show
		</h3>
		<p class="mt-1 text-sm text-muted">
			Gives you lines, rings and frames that move with the song, to build on. What you made yourself
			stays.
		</p>
	</div>
	{#if shows.progress}
		<GenerationProgress progress={shows.progress} oncancel={() => shows.cancel()} />
	{:else}
		<Select
			label="Theme"
			options={themeOptions}
			bind:value={
				() => shows.theme || '', (id) => (shows.theme = showThemeIds.find((known) => known === id))
			}
		/>
		<Slider
			label="How much happens"
			min={0}
			max={1}
			step={0.25}
			format={amountName}
			bind:value={shows.amount}
		/>
		<label class="flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={shows.hidesStage} />
			Hide the stage
		</label>
		<div class="flex flex-wrap gap-2">
			<Button size="small" onclick={() => write('song')}>{song}</Button>
			{#if editor.span}
				<Button size="small" variant="secondary" onclick={() => write('span')}>
					Only the marked span
				</Button>
			{/if}
		</div>
	{/if}
	{#if shows.error}
		<p role="alert" class="text-danger text-sm">{shows.error}</p>
	{/if}
</section>
