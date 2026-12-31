<!-- @component Undo, redo and play for the header of a lesson. -->
<script lang="ts">
	import IconButton from '#lib/editor/components/IconButton.svelte';
	import type { EditorState } from '#lib/editor/editorState.svelte.ts';

	let { editor }: { editor: EditorState } = $props();

	let toggle = $derived.by((): { icon: 'play' | 'pause'; label: string } => {
		if (editor.playback.playing) {
			return { icon: 'pause', label: 'Pause' };
		}
		return { icon: 'play', label: 'Play' };
	});
</script>

<div class="ml-4 flex items-center gap-1.5">
	<IconButton icon="undo" label="Undo" disabled={!editor.canUndo} onclick={() => editor.undo()} />
	<IconButton icon="redo" label="Redo" disabled={!editor.canRedo} onclick={() => editor.redo()} />
	<IconButton
		icon={toggle.icon}
		label={toggle.label}
		main
		onclick={() => editor.playback.toggle()}
	/>
</div>
