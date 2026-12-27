<!-- @component Copies a group or several things along a line or around a point. Each copy can be changed by itself. -->
<script lang="ts">
	import { Button, Field, Select, Slider } from '#lib/components/ui/index.ts';
	import type { Triple } from '#lib/elements/model.ts';
	import type { ElementEditing } from '../elements.svelte';
	import { tellProblem } from '../tellProblem';
	import TripleField from './TripleField.svelte';

	let { elements }: { elements: ElementEditing } = $props();

	const formOptions = [
		{ value: 'line', label: 'In a line' },
		{ value: 'ring', label: 'In a ring' }
	];
	const farthest = 1000;
	const mostCopies = 200;

	let form = $state('line');
	let count = $state(4);
	let step = $state.raw<Triple>([0, 0, -3]);
	/** Its x and y. The player looks along the lane at about this height. */
	let middle = $state([0, 1.6]);
	let degrees = $state(360);
	let isTurned = $state(true);

	/** The fields can be empty while they are typed in. */
	function copy(): void {
		const total = Math.min(mostCopies, Math.max(2, Math.round(count || 0)));
		if (form === 'line') {
			tellProblem(elements.copyAlongLine({ count: total, step }));
			return;
		}
		const [x, y] = middle.map((value) => value || 0);
		tellProblem(elements.copyAroundRing({ count: total, middle: [x, y, 0], degrees, isTurned }));
	}
</script>

<div class="grid grid-cols-2 gap-2">
	<Select label="Copies" options={formOptions} bind:value={form} />
	<Field label="How many in all" type="number" min="2" max={mostCopies} bind:value={count} />
</div>
{#if form === 'line'}
	<TripleField
		label="Step"
		value={step}
		min={-farthest}
		max={farthest}
		step={0.25}
		onchange={(next: Triple) => (step = next)}
	/>
{:else}
	<div class="grid grid-cols-2 gap-2">
		<Field label="Middle X" type="number" step="0.25" bind:value={middle[0]} />
		<Field label="Middle Y" type="number" step="0.25" bind:value={middle[1]} />
	</div>
	<Slider
		label="Spread"
		min={10}
		max={360}
		step={5}
		format={(value: number) => `${value}°`}
		bind:value={degrees}
	/>
	<label class="flex items-center gap-2 text-sm">
		<input type="checkbox" bind:checked={isTurned} />
		Lean like the spokes of a wheel
	</label>
{/if}
<Button size="small" onclick={copy}>Make the copies</Button>
