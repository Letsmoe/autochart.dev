<!-- @component Turns the side that new objects come from, over the 3D view. -->
<script lang="ts">
	import ArrowClockwiseIcon from 'phosphor-svelte/lib/ArrowClockwiseIcon';
	import ArrowCounterClockwiseIcon from 'phosphor-svelte/lib/ArrowCounterClockwiseIcon';
	import { showToast } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import { degreesText } from '../laneEditing';
	import BarButton from './bar/BarButton.svelte';

	let { editor }: { editor: EditorState } = $props();

	function turn(steps: number): void {
		const message = editor.lane.turn(steps);
		if (message) {
			showToast(message);
		}
	}
</script>

<div class="absolute top-3 left-3 flex flex-col items-start gap-2 text-sm" data-tour="lane">
	<div
		role="group"
		aria-label="Lane of new objects"
		class="flex rounded-lg border border-white/15 bg-night/60 backdrop-blur-md"
	>
		<BarButton
			label="Turn the lane left"
			icon={ArrowCounterClockwiseIcon}
			action="laneLeft"
			onclick={() => turn(-1)}
		/>
		<button
			type="button"
			class="min-w-16 cursor-pointer px-2 text-base font-semibold tabular-nums hover:bg-white/10"
			title="Turn the lane back to 0°"
			aria-label="Lane at {degreesText(editor.lane.rotation)}, turn back to 0°"
			onclick={() => editor.lane.reset()}
		>
			{degreesText(editor.lane.rotation)}
		</button>
		<BarButton
			label="Turn the lane right"
			icon={ArrowClockwiseIcon}
			action="laneRight"
			onclick={() => turn(1)}
		/>
	</div>
	{#if editor.lane.isTurnedAway}
		<p class="max-w-64 rounded-lg bg-night/80 px-3 py-2 text-muted">
			Objects at one beat all come from the same side. Placing one here turns the others too.
		</p>
	{/if}
</div>
