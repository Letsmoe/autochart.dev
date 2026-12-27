<!-- @component What the chosen tool would place in a cell. -->
<script lang="ts">
	import type { EditorState } from '../editorState.svelte';

	interface Props {
		editor: EditorState;
		/** Drawn with the pointer; otherwise the chosen one counts. */
		direction: number | undefined;
		drawn: boolean;
	}

	let { editor, direction, drawn }: Props = $props();

	/** Degrees that turn an arrow pointing down, by cut direction. */
	const turns = [180, 0, 90, -90, 135, -135, 45, -45];
	const anyDirection = 8;

	let shown = $derived.by(() => {
		if (direction === undefined) {
			return editor.direction;
		}
		return direction;
	});
	let color = $derived.by(() => {
		if (editor.tool === 'left') {
			return editor.content.colors.saberLeft;
		}
		return editor.content.colors.saberRight;
	});
</script>

{#if editor.tool === 'bomb'}
	<span class="size-1/2 rounded-full bg-[#3a3f55]/80 ring-2 ring-white/50"></span>
{:else if editor.tool !== 'wall'}
	<svg
		viewBox="-50 -50 100 100"
		class={['size-4/5', drawn ? 'opacity-95' : 'opacity-55']}
		style:rotate="{turns[shown] || 0}deg"
		aria-hidden="true"
	>
		<rect x="-44" y="-44" width="88" height="88" rx="16" fill={color} />
		{#if shown === anyDirection}
			<circle r="15" fill="white" />
		{:else}
			<path
				d="M-28 -30H28L0 -6Z"
				fill="white"
				stroke="white"
				stroke-width="6"
				stroke-linejoin="round"
			/>
		{/if}
	</svg>
{/if}
