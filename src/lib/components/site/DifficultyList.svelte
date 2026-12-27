<!-- @component A level's difficulties as tags, each with its notes per second. -->
<script lang="ts">
	import type { DifficultySummary } from '#lib/shared/catalogue.ts';
	import { difficultyLabel } from './formatting';

	let { difficulties }: { difficulties: DifficultySummary[] } = $props();
</script>

<ul class="flex flex-wrap gap-1.5" aria-label="Difficulties">
	{#each difficulties as difficulty (`${difficulty.characteristic} ${difficulty.name}`)}
		<li class="rounded-md border border-line bg-night px-2 py-0.5 text-xs font-semibold">
			{difficultyLabel(difficulty.name)}
			<span class="text-muted tabular-nums">
				{difficulty.notesPerSecond.toFixed(1)}<span aria-hidden="true">/s</span><span
					class="sr-only"
				>
					notes per second
				</span>
			</span>
		</li>
	{/each}
</ul>
