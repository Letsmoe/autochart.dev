<!-- @component A labelled range input that shows its value. -->
<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import NoteRange from './NoteRange.svelte';

	type Props = Omit<HTMLInputAttributes, 'value' | 'type'> & {
		label: string;
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		format?: (value: number) => string;
	};

	let {
		label,
		value = $bindable(0),
		min = 0,
		max = 100,
		step = 1,
		format = String,
		class: extraClass,
		...rest
	}: Props = $props();

	const sliderId = $props.id();
</script>

<div class={['flex flex-col gap-1.5', extraClass]}>
	<div class="flex items-baseline justify-between gap-3 text-sm">
		<label for={sliderId} class="font-semibold">{label}</label>
		<output for={sliderId} class="text-muted tabular-nums">{format(value)}</output>
	</div>
	<NoteRange {...rest} id={sliderId} {min} {max} {step} bind:value aria-valuetext={format(value)} />
</div>
