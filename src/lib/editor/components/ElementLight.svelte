<!-- @component How bright everything chosen is at the cursor, and the colours and the look of the main element. -->
<script lang="ts">
	import { Select, Slider } from '#lib/components/ui/index.ts';
	import { channelNames, channelsOf } from '#lib/elements/kinds.ts';
	import { isPiece, type Look } from '#lib/elements/model.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { ShownValues } from '../shownValues';
	import { tellProblem } from '../tellProblem';
	import ElementChannel from './ElementChannel.svelte';

	interface Props {
		editor: EditorState;
		shown: ShownValues;
	}

	let { editor, shown }: Props = $props();

	const lookOptions = [
		{ value: 'light', label: 'Pure light' },
		{ value: 'lamp', label: 'Lamp' },
		{ value: 'solid', label: 'Solid' },
		{ value: 'glass', label: 'Glass' }
	];
	const mostBrightness = 3;
	const percent = (share: number) => `${Math.round(share * 100)}%`;

	let { elements } = $derived(editor);
	/** Groups and parts of the stage have no channels. */
	let element = $derived.by(() => {
		if (elements.mainElement?.kind === 'stageObject') {
			return undefined;
		}
		return elements.mainElement;
	});
</script>

<Slider
	label="Brightness of the element"
	min={0}
	max={mostBrightness}
	step={0.05}
	format={percent}
	bind:value={
		() => shown.brightness,
		(brightness) => elements.changeAllShown({ brightness }, 'element-brightness')
	}
/>
{#if element}
	{#if isPiece(element.kind)}
		<Select
			label="Look"
			options={lookOptions}
			bind:value={
				() => element.look || 'light',
				(look: string) => tellProblem(elements.changeMain({ look: look as Look }))
			}
		/>
		<label class="flex items-center gap-2 text-sm">
			<input
				type="checkbox"
				checked={channelsOf(element).length > 1}
				onchange={(event) => elements.setGradient(event.currentTarget.checked)}
			/>
			Two colours that blend
		</label>
	{/if}
	{#each channelsOf(element) as channel, index (index)}
		<ElementChannel
			{editor}
			name={channelNames(element)[index]}
			{index}
			{channel}
			colors={shown.color}
		/>
	{/each}
{/if}
