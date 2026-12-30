<!-- @component One box for each character of a headset's code. The form gets the whole code as `code`. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { on } from 'svelte/events';
	import {
		boxAfter,
		emptyHeadsetCode,
		headsetCodeLength,
		withoutBox,
		withTyped
	} from '#lib/shared/headsetCode.ts';

	let boxes = $state.raw(emptyHeadsetCode);
	const inputs: HTMLInputElement[] = $state([]);
	/** What was typed into one box before the page had started. */
	let typedEarly = { index: 0, typed: '' };

	onMount(() => {
		if (typedEarly.typed !== '') enter(typedEarly.index, typedEarly.typed);
	});

	function moveTo(index: number): void {
		const last = headsetCodeLength - 1;
		const input = inputs[Math.max(0, Math.min(index, last))];
		input.focus();
		input.select();
	}

	function enter(index: number, typed: string): void {
		boxes = withTyped(boxes, index, typed);
		// Shows the stored character again if the typed one was refused
		inputs[index].value = boxes[index];
		moveTo(boxAfter(index, typed));
	}

	function handleInput(index: number, typed: string): void {
		if (inputs[index] === undefined) {
			typedEarly = { index, typed };
			return;
		}
		if (typed === '') {
			boxes = withoutBox(boxes, index);
			return;
		}
		enter(index, typed);
	}

	function handlePaste(index: number, event: ClipboardEvent): void {
		event.preventDefault();
		enter(index, event.clipboardData?.getData('text') || '');
	}

	function handleKey(index: number, event: KeyboardEvent): void {
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			moveTo(index - 1);
		}
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			moveTo(index + 1);
		}
		if (event.key === 'Backspace' && boxes[index] === '' && index > 0) {
			event.preventDefault();
			boxes = withoutBox(boxes, index - 1);
			moveTo(index - 1);
		}
	}

	function emptyWithForm(fieldset: HTMLFieldSetElement): (() => void) | undefined {
		if (!fieldset.form) return undefined;
		return on(fieldset.form, 'reset', () => {
			boxes = emptyHeadsetCode;
		});
	}
</script>

<fieldset class="min-w-0" {@attach emptyWithForm}>
	<legend class="sr-only">Code</legend>
	<input type="hidden" name="code" value={boxes.join('')} />
	<div class="flex items-center justify-center gap-1.5 sm:gap-2">
		{#each boxes as box, index (index)}
			{#if index === headsetCodeLength / 2}
				<span class="h-1 w-3 shrink-0 rounded-full bg-muted sm:w-4" aria-hidden="true"></span>
			{/if}
			<input
				bind:this={inputs[index]}
				class="control h-14 max-w-12 min-w-0 flex-1 px-0! text-center text-2xl font-semibold uppercase"
				bind:value={() => box, (typed: string) => handleInput(index, typed)}
				aria-label="Character {index + 1} of {headsetCodeLength}"
				autocomplete="off"
				autocapitalize="characters"
				spellcheck="false"
				required
				onfocus={(event) => event.currentTarget.select()}
				onpaste={(event) => handlePaste(index, event)}
				onkeydown={(event) => handleKey(index, event)}
			/>
		{/each}
	</div>
</fieldset>
