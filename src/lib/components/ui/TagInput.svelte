<!-- @component Tags as chips in a text field: a comma, Enter or leaving the field turns what was typed into one. -->
<script lang="ts">
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { withTagsIn } from '#lib/shared/tagText.ts';

	interface Props {
		label: string;
		/** Sends the tags with a form, separated by commas. */
		name?: string;
		tags?: string[];
		/** How many tags there may be. */
		limit?: number;
		maxlength?: number;
		placeholder?: string;
		/** Tags to add with a click. */
		suggestions?: string[];
	}

	let {
		label,
		name,
		tags = $bindable([]),
		limit = Infinity,
		maxlength,
		placeholder = '',
		suggestions = []
	}: Props = $props();

	const inputId = $props.id();

	let typed = $state('');
	let isFull = $derived(tags.length >= limit);
	let shownPlaceholder = $derived.by(() => {
		if (tags.length > 0) return '';
		return placeholder;
	});
	let offered = $derived(suggestions.filter((tag) => !tags.includes(tag)));

	function add(text: string): void {
		tags = withTagsIn(tags, text, limit);
		typed = '';
	}

	function remove(tag: string): void {
		tags = tags.filter((other) => other !== tag);
	}

	function addAtComma(): void {
		if (typed.includes(',')) add(typed);
	}

	function handleKey(event: KeyboardEvent): void {
		if (event.key === 'Enter' && typed.trim()) {
			event.preventDefault();
			add(typed);
			return;
		}
		if (event.key === 'Backspace' && !typed) tags = tags.slice(0, -1);
	}
</script>

<div class="flex min-w-0 flex-col gap-1.5">
	<label for={inputId} class="text-sm font-semibold">{label}</label>
	<div
		class="control flex min-h-11 flex-wrap items-center gap-1.5 px-2! py-1.5! has-[input:focus]:border-hand-right"
	>
		{#each tags as tag (tag)}
			<span
				class="flex max-w-full items-center gap-1 rounded-full bg-hand-right/25 py-0.5 pr-1 pl-3 text-sm font-semibold"
			>
				<span class="truncate">{tag}</span>
				<button
					type="button"
					class="grid size-5 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-white/20"
					onclick={() => remove(tag)}
				>
					<XIcon weight="bold" class="size-3" aria-hidden="true" />
					<span class="sr-only">Remove {tag}</span>
				</button>
			</span>
		{/each}
		<input
			id={inputId}
			type="text"
			class="min-w-10 flex-1 border-0 bg-transparent px-1 py-0.5 outline-none focus:ring-0"
			autocomplete="off"
			placeholder={shownPlaceholder}
			readonly={isFull}
			{maxlength}
			bind:value={typed}
			oninput={addAtComma}
			onkeydown={handleKey}
			onblur={() => add(typed)}
		/>
	</div>
	{#if name}
		<input type="hidden" {name} value={tags.join(', ')} />
	{/if}
	{#if offered.length > 0 && !isFull}
		<div role="group" aria-label="Suggestions" class="mt-0.5 flex flex-wrap gap-1.5">
			{#each offered as tag (tag)}
				<!-- The press keeps the focus in the field, which would add the unfinished word otherwise -->
				<button
					type="button"
					class="press cursor-pointer rounded-full bg-white/8 px-3 py-1 text-sm transition-colors hover:bg-hand-right/30"
					onmousedown={(event) => event.preventDefault()}
					onclick={() => add(tag)}
				>
					{tag}
				</button>
			{/each}
		</div>
	{/if}
</div>
