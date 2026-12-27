<!-- @component How often an element is there: on one side or both, in a row, a ring or a fan. -->
<script lang="ts">
	import { Select, Slider } from '#lib/components/ui/index.ts';
	import { plainArrangement } from '#lib/elements/kinds.ts';
	import type {
		Arrangement,
		ArrangementType,
		LightElement,
		MirrorType,
		Triple
	} from '#lib/elements/model.ts';
	import type { ElementEditing } from '../elements.svelte';
	import type { ShownValues } from '../shownValues';
	import { tellProblem } from '../tellProblem';
	import TripleField from './TripleField.svelte';

	interface Props {
		elements: ElementEditing;
		element: LightElement;
		shown: ShownValues;
	}

	let { elements, element, shown }: Props = $props();

	/** How far the fields go. The format has no such limits. */
	const farthest = { metres: 1000, copies: 64 };
	const mirrorOptions = [
		{ value: 'none', label: 'One side' },
		{ value: 'same', label: 'Both sides' },
		{ value: 'swapped', label: 'Both, colours swapped' }
	];
	const arrangementOptions = [
		{ value: 'single', label: 'Single' },
		{ value: 'row', label: 'Row' },
		{ value: 'ring', label: 'Ring' },
		{ value: 'fan', label: 'Fan' }
	];

	let { arrangement = plainArrangement, mirror = 'none' } = $derived(element);

	function arrange(values: Partial<Arrangement>, joinKey = ''): void {
		tellProblem(elements.changeMain({ arrangement: { ...arrangement, ...values } }, joinKey));
	}

	/** Changes what cues can change, at the cursor. */
	function show(values: Partial<ShownValues>): void {
		elements.changeShown(values, `element-${Object.keys(values).join()}`);
	}
</script>

<Select
	label="Sides"
	options={mirrorOptions}
	bind:value={
		() => mirror,
		(value: string) => tellProblem(elements.changeMain({ mirror: value as MirrorType }))
	}
/>
<Select
	label="Copies"
	options={arrangementOptions}
	bind:value={() => arrangement.type, (type: string) => arrange({ type: type as ArrangementType })}
/>
{#if arrangement.type !== 'single'}
	<Slider
		label="Number of copies"
		min={2}
		max={farthest.copies}
		bind:value={() => arrangement.count, (count) => arrange({ count }, 'element-count')}
	/>
{/if}
{#if arrangement.type === 'row'}
	<TripleField
		label="Spacing"
		value={shown.spacing}
		min={-farthest.metres}
		max={farthest.metres}
		step={0.25}
		onchange={(spacing: Triple) => show({ spacing })}
	/>
	<Slider
		label="Turn from copy to copy"
		min={-90}
		max={90}
		format={(degrees: number) => `${Math.round(degrees)}°`}
		bind:value={() => shown.twist, (twist) => show({ twist })}
	/>
{/if}
{#if arrangement.type === 'ring'}
	<Slider
		label="Radius"
		min={0}
		max={20}
		step={0.25}
		format={(metres: number) => `${Math.round(metres * 100) / 100} m`}
		bind:value={() => shown.radius, (radius) => show({ radius })}
	/>
{/if}
{#if arrangement.type === 'ring' || arrangement.type === 'fan'}
	<Slider
		label="Spread"
		min={0}
		max={360}
		step={5}
		format={(degrees: number) => `${Math.round(degrees)}°`}
		bind:value={() => shown.degrees, (degrees) => show({ degrees })}
	/>
{/if}
