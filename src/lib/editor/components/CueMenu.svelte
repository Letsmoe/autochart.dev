<!-- @component What can be done with the cues chosen in the timeline, shown right at them. -->
<script lang="ts">
	import CopyIcon from 'phosphor-svelte/lib/CopyIcon';
	import ListChecksIcon from 'phosphor-svelte/lib/ListChecksIcon';
	import RepeatIcon from 'phosphor-svelte/lib/RepeatIcon';
	import SunIcon from 'phosphor-svelte/lib/SunIcon';
	import TimerIcon from 'phosphor-svelte/lib/TimerIcon';
	import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
	import { showToast, Slider } from '#lib/components/ui/index.ts';
	import { lastNumber } from '#lib/elements/values.ts';
	import type { ElementEditing } from '../elements.svelte';
	import BarButton from './bar/BarButton.svelte';
	import BarDivider from './bar/BarDivider.svelte';
	import BarPopover from './bar/BarPopover.svelte';
	import FloatingBar from './bar/FloatingBar.svelte';
	import CueChanges from './CueChanges.svelte';
	import CueRepeat from './CueRepeat.svelte';
	import CueTiming from './CueTiming.svelte';

	interface Props {
		elements: ElementEditing;
		/** The middle of the cues, in pixels from the left of the timeline. */
		x: number;
		/** The timeline's. */
		width: number;
	}

	let { elements, x, width }: Props = $props();

	const percent = (share: number) => `${Math.round(share * 100)}%`;

	let ofStage = $derived(elements.chosenStageCues);

	function copyCues(): void {
		elements.copy();
		showToast('Copied. Paste puts them under the pointer, also on other elements.');
	}
</script>

<FloatingBar label="Chosen cues" {x} {width}>
	<BarPopover label="Timing" caption="Timing" icon={TimerIcon}>
		<CueTiming {elements} />
	</BarPopover>
	{#if elements.chosenElementCues.length > 0}
		<BarPopover label="What it changes" caption="Changes" icon={ListChecksIcon}>
			<CueChanges {elements} />
		</BarPopover>
	{/if}
	{#if ofStage.length > 0}
		<BarPopover label="Brightness of the stage" caption="Stage" icon={SunIcon}>
			<Slider
				label="Brightness of the stage"
				min={0}
				max={1}
				step={0.05}
				format={percent}
				bind:value={
					() => lastNumber(ofStage[0].brightness || 0, elements.show.paths),
					(brightness) => elements.changeStageCues(brightness, 'cue-stage')
				}
			/>
		</BarPopover>
	{/if}
	<BarPopover label="Repeat" caption="Repeat" icon={RepeatIcon}>
		<CueRepeat {elements} />
	</BarPopover>
	<BarDivider />
	<BarButton label="Copy" caption="Copy" icon={CopyIcon} action="copy" onclick={copyCues} />
	<BarButton
		label="Delete"
		caption="Delete"
		icon={TrashIcon}
		action="delete"
		onclick={() => elements.removeCues()}
	/>
</FloatingBar>
