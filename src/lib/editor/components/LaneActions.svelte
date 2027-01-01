<!-- @component The buttons of the floating bar that turn the side the selected objects come from. -->
<script lang="ts">
	import ArrowClockwiseIcon from 'phosphor-svelte/lib/ArrowClockwiseIcon';
	import ArrowCounterClockwiseIcon from 'phosphor-svelte/lib/ArrowCounterClockwiseIcon';
	import { showToast } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import BarButton from './bar/BarButton.svelte';

	let { editor }: { editor: EditorState } = $props();

	function turn(steps: number): void {
		const message = editor.lane.turnSelection(steps);
		if (message) {
			showToast(message);
		}
	}
</script>

<BarButton
	label="Come from farther left"
	icon={ArrowCounterClockwiseIcon}
	action="selectionLaneLeft"
	onclick={() => turn(-1)}
/>
<BarButton
	label="Come from farther right"
	icon={ArrowClockwiseIcon}
	action="selectionLaneRight"
	onclick={() => turn(1)}
/>
