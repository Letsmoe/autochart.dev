<!-- @component Where the main chosen element or group is at the cursor, in numbers. -->
<script lang="ts">
	import { Select } from '#lib/components/ui/index.ts';
	import type { Triple } from '#lib/elements/model.ts';
	import type { ElementEditing } from '../elements.svelte';
	import { farthest, turnStep } from '../placeLimits';
	import type { ShownValues } from '../shownValues';
	import ChangeTarget from './ChangeTarget.svelte';
	import TripleField from './TripleField.svelte';

	interface Props {
		elements: ElementEditing;
		shown: ShownValues;
	}

	const stepOptions = [
		{ value: '1', label: '1 m' },
		{ value: '0.5', label: '50 cm' },
		{ value: '0.25', label: '25 cm' },
		{ value: '0.1', label: '10 cm' },
		{ value: '0.05', label: '5 cm' },
		{ value: '0.01', label: '1 cm' }
	];

	const metreHints = [
		'Metres from the middle: right is positive, left is negative',
		'Metres above the floor',
		'Metres from the player: ahead is negative'
	];

	let { elements, shown }: Props = $props();

	function show(values: Partial<ShownValues>): void {
		elements.changeShown(values, `element-${Object.keys(values).join()}`);
	}
</script>

<ChangeTarget {elements} />
<div class="flex flex-col gap-1.5">
	<TripleField
		label="Position"
		hints={metreHints}
		value={shown.position}
		min={-farthest.metres}
		max={farthest.metres}
		step={elements.step}
		onchange={(position: Triple) => show({ position })}
	/>
	<TripleField
		label="Turn"
		value={shown.rotation}
		min={-farthest.degrees}
		max={farthest.degrees}
		step={turnStep}
		onchange={(rotation: Triple) => show({ rotation })}
	/>
	<TripleField
		label="Size"
		value={shown.scale}
		min={-farthest.size}
		max={farthest.size}
		step={0.1}
		onchange={(scale: Triple) => show({ scale })}
	/>
</div>
<Select
	label="Step"
	options={stepOptions}
	bind:value={() => String(elements.step), (step) => (elements.step = Number(step))}
/>
<p class="text-xs text-muted">
	While you pull a handle: Shift goes slowly and exactly, Ctrl goes in these steps.
</p>
