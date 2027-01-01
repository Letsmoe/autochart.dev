<!-- @component Asks for a beat to go to, or for the beats to select. -->
<script lang="ts">
	import { Button, Dialog, Field } from '#lib/components/ui/index.ts';
	import { beatOf, beatRangeOf } from '../beatInput';
	import type { BeatQuestion, EditorState } from '../editorState.svelte';

	let { editor }: { editor: EditorState } = $props();

	const questions: Record<BeatQuestion, { title: string; label: string; button: string }> = {
		beat: { title: 'Go to a beat', label: 'Beat', button: 'Go' },
		range: { title: 'Select certain beats', label: 'Beats', button: 'Select' }
	};
	const rangeHint = '2-4 from beat 2 to just before 4, 3 for one beat, +6 or -2 from the cursor';

	let text = $state('');
	let error = $state('');
	/** Stays while the window closes. */
	let question = $derived(questions[editor.asked || 'beat']);
	let hint = $derived(editor.asked === 'range' ? rangeHint : undefined);

	/** Returns what is wrong with the answer, if anything. */
	function answer(): string {
		if (editor.asked === 'beat') {
			const beat = beatOf(text);
			if (beat === undefined) {
				return 'Type a number, such as 12.5.';
			}
			editor.seekBeat(beat);
			return '';
		}
		const range = beatRangeOf(text, editor.cursorBeat);
		if (range === undefined) {
			return 'Type something like 2-4 or +6.';
		}
		editor.selectBeats(range.firstBeat, range.endBeat);
		return '';
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		error = answer();
		if (!error) {
			close();
		}
	}

	function close(): void {
		editor.asked = undefined;
		text = '';
		error = '';
	}
</script>

<Dialog
	bind:open={() => editor.asked !== undefined, (open) => open || close()}
	title={question.title}
	class="w-[min(24rem,calc(100vw-2rem))]"
>
	<form class="flex flex-col gap-4" onsubmit={submit} novalidate>
		<Field label={question.label} {hint} {error} autocomplete="off" autofocus bind:value={text} />
		<Button type="submit" size="small" class="self-end">{question.button}</Button>
	</form>
</Dialog>
