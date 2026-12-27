<!-- @component The buttons of the floating bar that only light events have. -->
<script lang="ts">
	import GaugeIcon from 'phosphor-svelte/lib/GaugeIcon';
	import LightbulbIcon from 'phosphor-svelte/lib/LightbulbIcon';
	import { Field } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import { isLightEvent, lookOfEvent, lookOfGroup } from '../lighting';
	import BarDivider from './bar/BarDivider.svelte';
	import BarPopover from './bar/BarPopover.svelte';
	import LightColors from './LightColors.svelte';
	import LightLook from './LightLook.svelte';

	let { editor }: { editor: EditorState } = $props();

	let beatmap = $derived(editor.difficulty.beatmap);
	let events = $derived(beatmap.basicEvents.filter((event) => editor.selection.has(event)));
	let lamps = $derived(events.filter(isLightEvent));
	let groups = $derived(beatmap.colorGroups.filter((group) => editor.selection.has(group)));
	/** Of the first one, which stands for all of them. */
	let look = $derived.by(() => {
		if (lamps.length > 0) {
			return lookOfEvent(lamps[0]);
		}
		if (groups.length > 0) {
			return lookOfGroup(groups[0]);
		}
		return undefined;
	});
	/** Rings and lasers, unless something else is selected too. */
	let onlyValues = $derived(
		events.length > 0 && lamps.length === 0 && events.length === editor.selection.size
	);

	function setValue(event: Event): void {
		const value = (event.currentTarget as HTMLInputElement).valueAsNumber;
		if (value >= 0) {
			editor.setSelected({ value }, 'light-value');
		}
	}
</script>

{#if look}
	<LightColors {editor} value={look.color} class="mx-0.5 size-7" />
	<BarPopover label="Kind and brightness" icon={LightbulbIcon}>
		<LightLook {editor} {look} />
	</BarPopover>
	<BarDivider />
{/if}
{#if onlyValues}
	<BarPopover label="Speed or value" icon={GaugeIcon}>
		<Field
			label="Speed or value"
			type="number"
			min="0"
			max="20"
			value={events[0].value}
			onchange={setValue}
		/>
	</BarPopover>
	<BarDivider />
{/if}
