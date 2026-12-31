<!-- @component Places that players will struggle with; choosing one goes there. -->
<script lang="ts">
	import { timeText } from '#lib/preview/levelChoice.ts';
	import { wholePercent } from '#lib/shared/percent.ts';
	import type { EditorState } from '../editorState.svelte';

	let { editor }: { editor: EditorState } = $props();

	let missedBy = $derived.by(() => {
		if (editor.missedHere?.isFromOthers) return 'by players';
		return 'in your plays';
	});

	function go(beat: number): void {
		editor.seekBeat(beat);
		editor.mode = 'notes';
	}
</script>

{#if editor.missedSpots.length > 0}
	<h3 class="menu-text mb-1 text-lg">Missed {missedBy}</h3>
	<ul class="mb-4 flex flex-col gap-1" aria-label="Missed {missedBy}">
		{#each editor.missedSpots as spot (spot.seconds)}
			<li>
				{@render place(spot.beat, `Missed ${wholePercent(spot.missShare)}% of the time`)}
			</li>
		{/each}
	</ul>
{/if}

{#if editor.hints.length === 0}
	<p class="text-sm text-muted">Nothing here is impossible to play.</p>
{:else}
	<p class="mb-3 text-sm text-muted">These places are hard to play. Click one to go there.</p>
	<ul class="flex flex-col gap-1">
		{#each editor.hints as hint, index (index)}
			<li>
				{@render place(hint.beat, hint.message)}
			</li>
		{/each}
	</ul>
{/if}

{#snippet place(beat: number, message: string)}
	<button
		type="button"
		class="glow press w-full cursor-pointer rounded-lg border border-line px-2 py-1 text-left text-sm [--glow-color:var(--color-warning)] hover:border-warning"
		onclick={() => go(beat)}
	>
		<span class="text-warning tabular-nums">
			{timeText(editor.tempo.seconds(beat))} · beat {Math.round(beat * 100) / 100}
		</span>
		<br />
		{message}
	</button>
{/snippet}
