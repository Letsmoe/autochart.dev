<!-- @component How long the chosen cues take, how they move and how far copies lag behind each other. -->
<script lang="ts">
	import { Select, Slider } from '#lib/components/ui/index.ts';
	import { delaySteps, runningBeats } from '#lib/elements/cueTiming.ts';
	import type { EasingName } from '#lib/elements/easings.ts';
	import type { ElementEditing } from '../elements.svelte';

	let { elements }: { elements: ElementEditing } = $props();

	const usualDurations = [0, 0.25, 0.5, 1, 2, 4, 8, 16, 32];
	const easingOptions: { value: EasingName; label: string }[] = [
		{ value: 'inOutSine', label: 'Softly' },
		{ value: 'linear', label: 'Evenly' },
		{ value: 'inQuad', label: 'Speeding up' },
		{ value: 'outQuad', label: 'Slowing down' },
		{ value: 'outBack', label: 'Too far and back' }
	];

	let ofElements = $derived(elements.chosenElementCues);
	let first = $derived([...ofElements.map(({ cue }) => cue), ...elements.chosenStageCues][0]);
	let firstDelay = $derived(ofElements[0]?.cue.delay || 0);
	let hasCopies = $derived(
		ofElements.some(({ cue, thing }) => delaySteps({ ...cue, delay: 1 }, thing, elements.show) > 0)
	);
	let duration = $derived(runningBeats({ ...first, repeat: 0 }, elements.show.paths));
	let durationOptions = $derived.by(() => {
		const durations = new Set([...usualDurations, duration]);
		return [...durations]
			.sort((one, other) => one - other)
			.map((duration) => ({ value: String(duration), label: durationLabel(duration) }));
	});

	function durationLabel(duration: number): string {
		if (duration === 0) {
			return 'At once';
		}
		if (duration === 1) {
			return '1 beat';
		}
		return `${Math.round(duration * 1000) / 1000} beats`;
	}

	function delayLabel(delay: number): string {
		if (delay === 0) {
			return 'All together';
		}
		if (delay < 0) {
			return `${-delay} beats, last one first`;
		}
		return `${delay} beats`;
	}
</script>

{#if first}
	<div class="grid grid-cols-2 gap-2">
		<Select
			label="Takes"
			options={durationOptions}
			bind:value={
				() => String(duration), (value) => elements.changeCues({ duration: Number(value) })
			}
		/>
		<Select
			label="Moves"
			options={easingOptions}
			bind:value={
				() => first.easing || 'linear',
				(value: string) => elements.changeCues({ easing: value as EasingName })
			}
		/>
	</div>
	{#if hasCopies}
		<Slider
			label="From copy to copy"
			min={-2}
			max={2}
			step={0.0625}
			format={delayLabel}
			bind:value={() => firstDelay, (delay) => elements.changeCues({ delay }, 'cue-delay')}
		/>
	{/if}
{/if}
