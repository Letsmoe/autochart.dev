<!-- @component The buttons of the floating bar that only notes, arcs and chains have. -->
<script lang="ts">
	import AngleIcon from 'phosphor-svelte/lib/AngleIcon';
	import BezierCurveIcon from 'phosphor-svelte/lib/BezierCurveIcon';
	import DotsThreeIcon from 'phosphor-svelte/lib/DotsThreeIcon';
	import SwapIcon from 'phosphor-svelte/lib/SwapIcon';
	import { Button, Field, showToast } from '#lib/components/ui/index.ts';
	import { isPreciseDirection } from '#lib/level/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import { turned } from '../flow';
	import BarButton from './bar/BarButton.svelte';
	import BarPopover from './bar/BarPopover.svelte';
	import Kbd from './Kbd.svelte';

	let { editor }: { editor: EditorState } = $props();

	let notes = $derived(
		editor.difficulty.beatmap.notes.filter((note) => editor.selection.has(note))
	);
	/** Without the directions that only Mapping Extensions has. */
	let angleOffset = $derived.by(() => {
		const [first] = notes;
		if (first !== undefined && isPreciseDirection(first.direction)) {
			return turned(first, 0).angleOffset;
		}
		return first?.angleOffset;
	});

	function tell(message: string): void {
		if (message) {
			showToast(message);
		}
	}

	function setAngle(event: Event): void {
		const { value, valueAsNumber } = event.currentTarget as HTMLInputElement;
		if (value !== '') {
			tell(editor.setAngleOffset(Math.min(180, Math.max(-180, Math.round(valueAsNumber)))));
		}
	}
</script>

{#if notes.length > 0}
	<BarPopover label="Angle" icon={AngleIcon}>
		<div class="grid grid-cols-2 gap-2">
			<Button size="small" variant="secondary" onclick={() => tell(editor.turnNotes(15))}>
				Left 15° <Kbd action="directionTurnLeft" plain />
			</Button>
			<Button size="small" variant="secondary" onclick={() => tell(editor.turnNotes(-15))}>
				Right 15° <Kbd action="directionTurnRight" plain />
			</Button>
		</div>
		<Field
			label="Degrees left of the arrow’s direction"
			type="number"
			min="-180"
			max="180"
			value={angleOffset}
			onchange={setAngle}
		/>
	</BarPopover>
{/if}
{#if editor.hasColors}
	<BarButton
		label="Swap colours"
		icon={SwapIcon}
		action="swapColors"
		onclick={() => editor.swapColors()}
	/>
{/if}
{#if editor.canAddArc}
	<BarButton
		label="Join with an arc"
		icon={BezierCurveIcon}
		action="arc"
		onclick={() => editor.addArc()}
	/>
{/if}
{#if editor.canAddChain}
	<BarButton
		label="Make a chain"
		icon={DotsThreeIcon}
		action="chain"
		onclick={() => editor.addChain()}
	/>
{/if}
