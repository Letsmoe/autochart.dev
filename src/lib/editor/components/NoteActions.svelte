<!-- @component The buttons of the floating bar that only notes, walls and chains have. -->
<script lang="ts">
	import BezierCurveIcon from 'phosphor-svelte/lib/BezierCurveIcon';
	import DotsThreeIcon from 'phosphor-svelte/lib/DotsThreeIcon';
	import ResizeIcon from 'phosphor-svelte/lib/ResizeIcon';
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import SwapIcon from 'phosphor-svelte/lib/SwapIcon';
	import { Field } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import BarButton from './bar/BarButton.svelte';
	import BarPopover from './bar/BarPopover.svelte';

	let { editor }: { editor: EditorState } = $props();

	const anyDirection = 8;

	let beatmap = $derived(editor.difficulty.beatmap);
	let notes = $derived(beatmap.notes.filter((note) => editor.selection.has(note)));
	let walls = $derived(beatmap.walls.filter((wall) => editor.selection.has(wall)));
	let chains = $derived(beatmap.chains.filter((chain) => editor.selection.has(chain)));
	let hasColors = $derived(
		notes.length + chains.length > 0 || beatmap.arcs.some((arc) => editor.selection.has(arc))
	);
	let isJoinable = $derived(notes.length === 2 && notes[0].color === notes[1].color);
	let canBeChain = $derived(notes.length === 1 && notes[0].direction !== anyDirection);

	/** Only asked while everything selected is of one kind, as other kinds have no such value. */
	let onlyWalls = $derived(walls.length > 0 && walls.length === editor.selection.size);
	let onlyChains = $derived(chains.length > 0 && chains.length === editor.selection.size);

	function setNumber(key: string, event: Event): void {
		const value = Number((event.currentTarget as HTMLInputElement).value);
		if (value > 0) {
			editor.setSelected({ [key]: value });
		}
	}
</script>

{#if onlyWalls}
	<BarPopover label="Size of the wall" icon={ResizeIcon}>
		<div class="grid grid-cols-3 gap-2">
			<Field
				label="Beats"
				type="number"
				step="0.25"
				min="0.05"
				value={walls[0].duration}
				onchange={(event: Event) => setNumber('duration', event)}
			/>
			<Field
				label="Width"
				type="number"
				min="1"
				max="4"
				value={walls[0].width}
				onchange={(event: Event) => setNumber('width', event)}
			/>
			<Field
				label="Height"
				type="number"
				min="1"
				max="5"
				value={walls[0].height}
				onchange={(event: Event) => setNumber('height', event)}
			/>
		</div>
	</BarPopover>
{/if}
{#if onlyChains}
	<BarPopover label="Shape of the chain" icon={SlidersHorizontalIcon}>
		<div class="grid grid-cols-2 gap-2">
			<Field
				label="Links"
				type="number"
				min="2"
				max="30"
				value={chains[0].slices}
				onchange={(event: Event) => setNumber('slices', event)}
			/>
			<Field
				label="Squish"
				type="number"
				step="0.05"
				min="0.1"
				max="2"
				value={chains[0].squish}
				onchange={(event: Event) => setNumber('squish', event)}
			/>
		</div>
	</BarPopover>
{/if}
{#if hasColors}
	<BarButton
		label="Swap colours"
		icon={SwapIcon}
		action="swapColors"
		onclick={() => editor.swapColors()}
	/>
{/if}
{#if isJoinable}
	<BarButton
		label="Join with an arc"
		icon={BezierCurveIcon}
		action="arc"
		onclick={() => editor.addArc()}
	/>
{/if}
{#if canBeChain}
	<BarButton
		label="Make a chain"
		icon={DotsThreeIcon}
		action="chain"
		onclick={() => editor.addChain()}
	/>
{/if}
