<!-- @component The three colours a light event can have, as they are on the stage. -->
<script lang="ts">
	import type { EditorState } from '../editorState.svelte';
	import type { LightColor } from '../lighting';

	interface Props {
		editor: EditorState;
		value: LightColor;
		class?: string;
	}

	let { editor, value, class: sizeClass = 'size-10' }: Props = $props();

	let colors = $derived.by(() => {
		const { environmentLeft, environmentRight, environmentWhite } = editor.content.colors;
		return [
			{ name: 'First colour', value: 0, swatch: environmentLeft },
			{ name: 'Second colour', value: 1, swatch: environmentRight },
			{ name: 'White', value: 2, swatch: environmentWhite }
		] as const;
	});
</script>

<div role="group" aria-label="Light colour" class="flex gap-2">
	{#each colors as color (color.value)}
		<button
			type="button"
			class={[
				'glow press cursor-pointer rounded-full border-2',
				sizeClass,
				value === color.value ? 'border-white' : 'border-line'
			]}
			style:background-color={color.swatch}
			style:--glow-color={color.swatch}
			aria-label={color.name}
			title={color.name}
			aria-pressed={value === color.value}
			onclick={() => editor.paint({ color: color.value })}
		></button>
	{/each}
</div>
