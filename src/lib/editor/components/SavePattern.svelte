<!-- @component The button of the floating bar that saves the selection as a pattern. -->
<script lang="ts">
	import BookmarkSimpleIcon from 'phosphor-svelte/lib/BookmarkSimpleIcon';
	import { Button, Field, showToast } from '#lib/components/ui/index.ts';
	import { contentOf } from '#lib/patterns/clipping.ts';
	import PatternPreview from '#lib/patterns/PatternPreview.svelte';
	import { editorPatterns } from '#lib/patterns/patternStore.svelte.ts';
	import {
		parseContent,
		PatternError,
		patternLimits,
		type PatternContent
	} from '#lib/shared/patterns.ts';
	import type { EditorState } from '../editorState.svelte';
	import BarPopover from './bar/BarPopover.svelte';

	let { editor }: { editor: EditorState } = $props();

	let name = $state('');

	let content = $derived(
		contentOf(editor.difficulty.beatmap, editor.level.info.beatsPerMinute, editor.selection)
	);

	/** Nothing if the selection cannot be a pattern, after telling why. */
	function checkedContent(selected: PatternContent): PatternContent | undefined {
		try {
			return parseContent(selected);
		} catch (failure) {
			if (!(failure instanceof PatternError)) {
				throw failure;
			}
			showToast(failure.message, 'error');
			return undefined;
		}
	}

	async function save(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (content === undefined || !name.trim()) {
			return;
		}
		const checked = checkedContent(content);
		if (checked !== undefined && (await editorPatterns().save(name.trim(), checked))) {
			showToast(`“${name.trim()}” is saved. Find it under Patterns.`, 'success');
			name = '';
		}
	}
</script>

<BarPopover label="Save as pattern" icon={BookmarkSimpleIcon}>
	{#if content}
		<form class="flex flex-col gap-3" onsubmit={save}>
			<div class="rounded-lg bg-night p-2">
				<PatternPreview {content} />
			</div>
			<Field
				label="Name of the pattern"
				bind:value={name}
				maxlength={patternLimits.nameLength}
				required
			/>
			<Button type="submit" size="small">Save pattern</Button>
		</form>
	{/if}
</BarPopover>
