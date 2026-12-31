<!-- @component The pattern somebody came with from the workshop, ready to put into the level. -->
<script lang="ts">
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { showToast } from '#lib/components/ui/index.ts';
	import PatternCard from '#lib/patterns/PatternCard.svelte';
	import { editorPatterns } from '#lib/patterns/patternStore.svelte.ts';
	import { asBorrowed, type SharedPattern } from '#lib/shared/patterns.ts';
	import type { EditorState } from '../editorState.svelte';
	import { placePattern, startPatternDrag } from '../patternDrag';

	interface Props {
		editor: EditorState;
		pattern: SharedPattern;
		userId: string | undefined;
		onclose: () => void;
	}

	let { editor, pattern, userId, onclose }: Props = $props();

	const buttonClass =
		'glow press grid size-7 cursor-pointer place-items-center rounded-md bg-raised/80';

	let isOwn = $derived(pattern.ownerId === userId);
	let dragged = $derived.by(() => {
		if (isOwn) return { content: pattern.content, sharedId: pattern.id };
		return { content: asBorrowed(pattern.content), sharedId: pattern.id };
	});

	async function keep(): Promise<void> {
		if (await editorPatterns().adopt(pattern)) {
			showToast(`“${pattern.name}” is one of yours now.`, 'success');
		}
	}
</script>

<section class="flex flex-col gap-2 border-b border-line pb-4" aria-label="From the workshop">
	<h3 class="text-sm font-semibold text-muted">From the workshop</h3>
	<PatternCard
		name={pattern.name}
		content={pattern.content}
		note="by {pattern.ownerName}"
		action="Insert"
		draggable="true"
		ondragstart={(event: DragEvent) => startPatternDrag(event, dragged)}
		onclick={() => placePattern(editor, dragged, editor.cursorBeat)}
	>
		{#snippet buttons()}
			{#if !isOwn}
				<button
					type="button"
					class={buttonClass}
					aria-label="Keep {pattern.name}"
					title="Add to yours"
					onclick={() => void keep()}
				>
					<PlusIcon weight="bold" aria-hidden="true" />
				</button>
			{/if}
			<button
				type="button"
				class={buttonClass}
				aria-label="Put {pattern.name} away"
				title="Put away"
				onclick={onclose}
			>
				<XIcon weight="bold" aria-hidden="true" />
			</button>
		{/snippet}
	</PatternCard>
	<p class="text-sm text-muted">Click it to insert it here, or drag it onto the timeline.</p>
</section>
