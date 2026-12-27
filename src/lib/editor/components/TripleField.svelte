<!-- @component Three number fields in a row, for a place, a rotation or a size. -->
<script lang="ts">
	import type { Triple } from '#lib/elements/model.ts';
	import { axes } from '../axes';

	interface Props {
		label: string;
		/** Says for each axis what its number means. */
		hints?: string[];
		value: Triple;
		min: number;
		max: number;
		step: number;
		onchange: (value: Triple) => void;
	}

	let { label, hints = [], value, min, max, step, onchange }: Props = $props();

	/** What is not a number, as while a minus is typed, changes nothing. */
	function change(axis: number, input: HTMLInputElement): void {
		const number = input.valueAsNumber;
		if (!Number.isFinite(number)) {
			return;
		}
		const next: Triple = [...value];
		next[axis] = Math.min(max, Math.max(min, number));
		onchange(next);
	}
</script>

<fieldset class="flex items-center gap-1.5">
	<legend class="sr-only">{label}</legend>
	<span class="w-16 shrink-0 text-sm font-semibold" aria-hidden="true">{label}</span>
	{#each axes as { name, color }, axis (name)}
		<div class="relative min-w-0 grow" title={hints[axis]}>
			<span
				class="pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs font-bold"
				style:color
				aria-hidden="true"
			>
				{name}
			</span>
			<input
				type="number"
				class="control w-full min-w-0 py-1! pr-1! pl-6! text-sm tabular-nums"
				aria-label="{label} {name}"
				{min}
				{max}
				{step}
				value={Number(value[axis].toFixed(3))}
				oninput={(event) => change(axis, event.currentTarget)}
			/>
		</div>
	{/each}
</fieldset>
