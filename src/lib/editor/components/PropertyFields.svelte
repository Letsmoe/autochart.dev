<!-- @component The button for the numbers that all selected objects have, to set them at once. -->
<script lang="ts">
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import { Field, Select } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import { sharedProperties, type Property, type SharedProperty } from '../properties';
	import BarPopover from './bar/BarPopover.svelte';

	let { editor }: { editor: EditorState } = $props();

	let shared = $derived(
		sharedProperties(editor.difficulty.beatmap, editor.selection, editor.isExtended)
	);

	function optionsOf({ property, value }: SharedProperty): { value: string; label: string }[] {
		const options = (property.options || []).map((label, index) => ({
			value: String(index),
			label
		}));
		if (value === undefined) {
			return [{ value: '', label: 'Mixed' }, ...options];
		}
		return options;
	}

	function set(property: Property, text: string): void {
		if (text !== '' && Number.isFinite(Number(text))) {
			editor.setProperty(property, Number(text));
		}
	}
</script>

<BarPopover label="Values" icon={SlidersHorizontalIcon}>
	<div class="grid grid-cols-2 gap-2">
		{#each shared as { property, value } (property.key)}
			{#if property.options}
				<Select
					label={property.label}
					options={optionsOf({ property, value })}
					bind:value={() => String(value ?? ''), (text: string) => set(property, text)}
				/>
			{:else}
				<Field
					label={property.label}
					type="number"
					min={property.min}
					max={property.max}
					step={property.step || 1}
					placeholder="Mixed"
					value={value ?? ''}
					onchange={(event: Event) =>
						set(property, (event.currentTarget as HTMLInputElement).value)}
				/>
			{/if}
		{/each}
	</div>
</BarPopover>
