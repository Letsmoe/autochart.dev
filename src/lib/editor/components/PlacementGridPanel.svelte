<!-- @component Turns Mapping Extensions on for the level and sets the grid that things are placed on. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Field, Select, showToast, Toggle } from '#lib/components/ui/index.ts';
	import { withoutExtended } from '../extendedObjects';
	import type { EditorState } from '../editorState.svelte';
	import { GridPresets } from '../gridPresets.svelte';
	import {
		checkedGrid,
		gridLimits,
		isSameGrid,
		usualGrid,
		type PlacementGrid
	} from '../placementGrid';
	import PanelSection from './PanelSection.svelte';

	let { editor }: { editor: EditorState } = $props();

	const fields: { name: keyof PlacementGrid; label: string; step: number }[] = [
		{ name: 'columns', label: 'Columns', step: 1 },
		{ name: 'rows', label: 'Rows', step: 1 },
		{ name: 'cellWidth', label: 'Cell width', step: 0.05 },
		{ name: 'cellHeight', label: 'Cell height', step: 0.05 },
		{ name: 'offsetX', label: 'Move right', step: 0.05 },
		{ name: 'offsetY', label: 'Move up', step: 0.05 }
	];
	const presets = new GridPresets();

	let presetName = $state('');

	let grid = $derived(editor.placementGrid || usualGrid);
	let isOn = $derived(editor.placementGrid !== undefined);
	let chosen = $derived(presets.all.find((preset) => isSameGrid(preset.grid, grid)));
	let isOwn = $derived(chosen !== undefined && presets.own.includes(chosen));
	let options = $derived.by(() => {
		const names = presets.all.map(({ name }) => ({ value: name, label: name }));
		if (chosen !== undefined) {
			return names;
		}
		return [{ value: '', label: 'Your own sizes' }, ...names];
	});
	let countText = $derived.by(() => {
		if (editor.extendedCount === 1) {
			return '1 object of this difficulty needs the mod.';
		}
		return `${editor.extendedCount} objects of this difficulty need the mod.`;
	});

	onMount(() => presets.restore());

	function turn(event: Event): void {
		if ((event.target as HTMLInputElement).checked) {
			editor.setPlacementGrid(usualGrid);
			return;
		}
		editor.setPlacementGrid(undefined);
	}

	function setField(name: keyof PlacementGrid, event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const next = checkedGrid({ ...grid, [name]: input.valueAsNumber });
		input.value = String(next[name]);
		editor.setPlacementGrid(next);
	}

	function choosePreset(event: Event): void {
		const name = (event.currentTarget as HTMLSelectElement).value;
		const preset = presets.all.find((other) => other.name === name);
		if (preset !== undefined) {
			editor.setPlacementGrid(preset.grid);
		}
	}

	function savePreset(event: SubmitEvent): void {
		event.preventDefault();
		const refusal = presets.save(presetName, grid);
		if (refusal) {
			showToast(refusal);
			return;
		}
		presetName = '';
	}

	function selectExtended(): void {
		editor.selection = new Set(withoutExtended(editor.difficulty.beatmap).extended);
		editor.selectedByHand = true;
	}

	function moveIntoGrid(): void {
		editor.apply(withoutExtended(editor.difficulty.beatmap).edit);
	}
</script>

<PanelSection id="extensions" title="Mapping Extensions" note={isOn ? 'On' : ''}>
	<Toggle
		label="Place beyond 4 × 3"
		checked={isOn}
		onchange={turn}
		class="self-start px-3! py-1! text-base!"
	/>
	<p class="text-sm text-muted">
		Players then need AutoChart or the mod Mapping Extensions; without one of them the game does not
		start the difficulty.
	</p>
	{#if editor.extendedCount > 0}
		<div class="flex flex-col gap-2 rounded-lg bg-night/60 p-3 text-sm">
			<p>{countText}</p>
			<div class="grid grid-cols-2 gap-2">
				<Button size="small" variant="secondary" onclick={selectExtended}>Select them</Button>
				<Button size="small" variant="secondary" onclick={moveIntoGrid}>Fit to 4 × 3</Button>
			</div>
		</div>
	{/if}
	{#if isOn}
		<Select label="Grid" {options} value={chosen?.name || ''} onchange={choosePreset} />
		<div class="grid grid-cols-2 gap-2">
			{#each fields as { name, label, step } (name)}
				<Field
					{label}
					type="number"
					{step}
					min={gridLimits[name].lowest}
					max={gridLimits[name].highest}
					value={grid[name]}
					onchange={(event: Event) => setField(name, event)}
				/>
			{/each}
		</div>
		{#if isOwn && chosen}
			<Button size="small" variant="secondary" onclick={() => presets.remove(chosen.name)}>
				Forget “{chosen.name}”
			</Button>
		{:else if !chosen}
			<form class="flex items-end gap-2" onsubmit={savePreset}>
				<Field label="Save this grid as" bind:value={presetName} maxlength={30} class="grow" />
				<Button size="small" type="submit">Save</Button>
			</form>
		{/if}
	{/if}
</PanelSection>
