<!-- @component The notes, bombs, walls and chains that a hint is about, in the colours of the level. -->
<script lang="ts">
	import type { Beatmap } from '#lib/level/index.ts';
	import type { LevelColors } from '#lib/preview/colors.ts';
	import { pictureOfObjects } from '#lib/preview/objectPictures.ts';
	import type { EditorState } from '../editorState.svelte';
	import type { HintObjects } from '../hints/hint';
	import { hintPicture } from '../hints/picture';

	let { editor, objects }: { editor: EditorState; objects: HintObjects } = $props();

	// As text, so that edits elsewhere in the level do not draw the picture again
	let shown = $derived(
		JSON.stringify(hintPicture(objects, editor.tempo, editor.difficulty.noteJumpSpeed))
	);
	let colors = $derived(JSON.stringify(editor.content.colors));

	function picture(shownObjects: string, ownColors: string) {
		return pictureOfObjects(
			JSON.parse(shownObjects) as Beatmap,
			JSON.parse(ownColors) as LevelColors
		);
	}
</script>

<canvas
	class="aspect-[18/11] w-full rounded-md bg-night"
	width="360"
	height="220"
	aria-hidden="true"
	{@attach picture(shown, colors)}
></canvas>
