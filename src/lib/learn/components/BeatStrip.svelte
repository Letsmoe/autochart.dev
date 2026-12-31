<!-- @component What plays when: a column per half beat with the drums, the melody and the learner's notes. -->
<script lang="ts">
	import type { EditorState } from '#lib/editor/editorState.svelte.ts';
	import { isOn } from '../rules/finding.ts';
	import { beatsPerBar, drumBeats, melodyBeats, type Song } from '../songs.ts';

	let { editor, song }: { editor: EditorState; song: Song } = $props();

	const step = 0.5;

	/** Without the count-in and the last bar. */
	let columns = $derived(
		Array.from(
			{ length: (song.beats - 2 * beatsPerBar) / step },
			(_, index) => beatsPerBar + index * step
		)
	);
	let rows = $derived([
		{ name: 'Drums', beats: drumBeats(song), color: 'bg-ink' },
		{ name: 'Melody', beats: melodyBeats(song), color: 'bg-warning' },
		{
			name: 'You',
			beats: editor.difficulty.beatmap.notes.map((note) => note.beat),
			color: 'bg-hand-right'
		}
	]);

	function isNow(beat: number): boolean {
		return editor.beat >= beat && editor.beat < beat + step;
	}
</script>

<div class="flex gap-2 border-t border-line bg-surface px-3 py-1.5 text-xs text-muted">
	<div class="flex w-14 shrink-0 flex-col justify-between">
		{#each rows as row (row.name)}
			<span class="h-3 leading-3">{row.name}</span>
		{/each}
	</div>
	<div class="flex min-w-0 grow">
		{#each columns as beat (beat)}
			<button
				type="button"
				class={[
					'flex min-w-0 grow cursor-pointer flex-col items-center gap-0.5 rounded-sm',
					beat % beatsPerBar === 0 && 'border-l border-white/30',
					isNow(beat) && 'bg-white/15'
				]}
				aria-label="Go to beat {beat}"
				tabindex="-1"
				onclick={() => editor.seekBeat(beat)}
			>
				{#each rows as row (row.name)}
					<span class="grid h-3 place-items-center">
						<span
							class={[
								'size-2 rounded-full',
								isOn(beat, row.beats) && row.color,
								!isOn(beat, row.beats) && 'bg-white/8'
							]}
						></span>
					</span>
				{/each}
			</button>
		{/each}
	</div>
</div>
