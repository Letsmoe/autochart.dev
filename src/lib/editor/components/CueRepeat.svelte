<!-- @component Repeats the chosen cues later in the song. -->
<script lang="ts">
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import type { ElementEditing } from '../elements.svelte';

	let { elements }: { elements: ElementEditing } = $props();

	const fieldClass = 'control w-14! px-1.5! py-1! text-sm tabular-nums';

	const mostRepeats = 1000;
	const longestGap = 1000;

	let repeatBeats = $state(4);
	let repeatTimes = $state(4);

	function repeat(): void {
		const problem = elements.repeatCues(repeatBeats, repeatTimes);
		if (problem) {
			showToast(problem, 'info');
		}
	}
</script>

<div class="flex flex-wrap items-center gap-1.5 text-sm">
	<input
		type="number"
		class={fieldClass}
		aria-label="How often to repeat"
		min={1}
		max={mostRepeats}
		bind:value={
			() => repeatTimes, (times) => (repeatTimes = Math.min(mostRepeats, Math.round(times || 1)))
		}
	/>
	times, every
	<input
		type="number"
		class={fieldClass}
		aria-label="Beats between repeats"
		min={0.25}
		max={longestGap}
		step={0.25}
		bind:value={() => repeatBeats, (beats) => (repeatBeats = beats || 1)}
	/>
	beats
</div>
<Button size="small" onclick={repeat}>Add the repeats</Button>
