<!-- @component The button that gives the selected notes and walls a colour of their own. -->
<script lang="ts">
	import PaletteIcon from 'phosphor-svelte/lib/PaletteIcon';
	import { Button, ColorField } from '#lib/components/ui/index.ts';
	import { ownCssColor } from '#lib/preview/colors.ts';
	import type { EditorState } from '../editorState.svelte';
	import { colorOfHex } from '../stageChoice';
	import BarPopover from './bar/BarPopover.svelte';

	let { editor }: { editor: EditorState } = $props();

	const mostSuggestions = 14;

	let colors = $derived(editor.content.colors);
	let notes = $derived(
		editor.difficulty.beatmap.notes.filter((note) => editor.selection.has(note))
	);
	let walls = $derived(
		editor.difficulty.beatmap.walls.filter((wall) => editor.selection.has(wall))
	);
	let isColored = $derived([...notes, ...walls].some((item) => ownCssColor(item) !== undefined));
	/** Of the first one; the others may have other colours. */
	let shown = $derived.by(() => {
		const [note] = notes;
		if (note !== undefined) {
			return ownCssColor(note) || [colors.saberLeft, colors.saberRight][note.color];
		}
		return ownCssColor(walls[0]) || colors.obstacle;
	});
	let suggestions = $derived.by((): string[] => {
		const { beatmap } = editor.difficulty;
		const own = [...beatmap.notes, ...beatmap.walls].map(ownCssColor);
		const all: (string | undefined)[] = [...Object.values<string>({ ...colors }), ...own];
		return [...new Set(all)].filter((color) => color !== undefined).slice(0, mostSuggestions);
	});
</script>

{#if notes.length + walls.length > 0}
	<BarPopover label="Colour" icon={PaletteIcon}>
		<ColorField
			label="Colour of the selected"
			value={shown}
			{suggestions}
			onchange={(hex: string) => editor.setOwnColor(colorOfHex(hex))}
		/>
		<p class="text-sm text-muted">
			Players see it with the mod Chroma. Without it, the usual colours are there.
		</p>
		{#if isColored}
			<Button size="small" variant="secondary" onclick={() => editor.setOwnColor()}>
				Usual colours
			</Button>
		{/if}
	</BarPopover>
{/if}
