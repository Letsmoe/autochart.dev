<!-- @component Places that players will struggle with; choosing one goes there. -->
<script lang="ts">
	import { timeText } from '#lib/preview/levelChoice.ts';
	import type { EditorState } from '../editorState.svelte';

	let { editor }: { editor: EditorState } = $props();

	function go(beat: number): void {
		editor.seekBeat(beat);
		editor.mode = 'notes';
	}
</script>

{#if editor.hints.length === 0}
	<p class="text-sm text-muted">No unplayable patterns found.</p>
{:else}
	<ul class="flex flex-col gap-1">
		{#each editor.hints as hint, index (index)}
			<li>
				<button
					type="button"
					class="glow press w-full cursor-pointer rounded-lg border border-line px-2 py-1 text-left text-sm [--glow-color:var(--color-warning)] hover:border-warning"
					onclick={() => go(hint.beat)}
				>
					<span class="text-warning tabular-nums">
						{timeText(editor.tempo.seconds(hint.beat))} · beat {Math.round(hint.beat * 100) / 100}
					</span>
					<br />
					{hint.message}
				</button>
			</li>
		{/each}
	</ul>
{/if}
