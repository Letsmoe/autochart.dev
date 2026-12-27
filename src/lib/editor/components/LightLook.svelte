<!-- @component How light events light up and how brightly, for the brush and for the selected ones. -->
<script lang="ts">
	import { Select, Slider } from '#lib/components/ui/index.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { LightBrush, LightStyle } from '../lighting';

	interface Props {
		editor: EditorState;
		look: LightBrush;
	}

	let { editor, look }: Props = $props();

	const styleOptions: { value: LightStyle; label: string }[] = [
		{ value: 'on', label: 'On' },
		{ value: 'flash', label: 'Flash' },
		{ value: 'fade', label: 'Fade out' },
		{ value: 'transition', label: 'Blend from before' },
		{ value: 'off', label: 'Off' }
	];
</script>

<Select
	label="Kind of event"
	options={styleOptions}
	bind:value={() => look.style, (style: string) => editor.paint({ style: style as LightStyle })}
/>
<Slider
	label="Brightness"
	min={0.1}
	max={1.5}
	step={0.05}
	format={(brightness: number) => `${Math.round(brightness * 100)}%`}
	bind:value={() => look.brightness, (brightness) => editor.paint({ brightness }, 'brightness')}
/>
