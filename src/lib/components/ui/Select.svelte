<!-- @component A labelled drop-down list. -->
<script lang="ts" module>
	export interface SelectOption {
		value: string;
		label: string;
	}
</script>

<script lang="ts">
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import type { HTMLSelectAttributes } from 'svelte/elements';

	type Props = Omit<HTMLSelectAttributes, 'value'> & {
		label: string;
		options: SelectOption[];
		value?: string;
		/** Low, with the label beside it, for toolbars. */
		compact?: boolean;
		/** The label is only read out. */
		hiddenLabel?: boolean;
	};

	let {
		label,
		options,
		value = $bindable(),
		compact = false,
		hiddenLabel = false,
		class: extraClass,
		...rest
	}: Props = $props();

	const selectId = $props.id();
	let layout = $derived.by(() => {
		if (compact) return 'items-center gap-2';
		return 'flex-col gap-1.5';
	});
</script>

<div class={['flex', layout, extraClass]}>
	<label
		for={selectId}
		class={['text-sm font-semibold whitespace-nowrap', hiddenLabel && 'sr-only']}
	>
		{label}
	</label>
	<span class="select-frame glow">
		<select {...rest} id={selectId} class={['control', compact && 'h-8 py-0 text-sm']} bind:value>
			{#each options as option (option.value)}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
		<CaretDownIcon weight="bold" class="select-arrow" aria-hidden="true" />
	</span>
</div>
