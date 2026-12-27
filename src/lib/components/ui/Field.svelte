<!-- @component A labelled input or text area, with an optional hint and error below. -->
<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		label: string;
		hint?: string;
		error?: string;
		/** A textarea, which gets only `name`, `required`, `maxlength` and `placeholder` of the other attributes. */
		multiline?: boolean;
		rows?: number;
		value?: string | number;
	};

	let {
		label,
		hint,
		error,
		multiline = false,
		rows = 4,
		value = $bindable(''),
		type = 'text',
		class: extraClass,
		...rest
	}: Props = $props();

	const fieldId = $props.id();
	const hintId = `${fieldId}-hint`;
	const errorId = `${fieldId}-error`;

	let describedBy = $derived(
		[hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
	);
</script>

<div class={['flex flex-col gap-1.5', extraClass]}>
	<label for={fieldId} class="text-sm font-semibold">{label}</label>
	{#if multiline}
		<textarea
			id={fieldId}
			class="control"
			{rows}
			bind:value
			aria-describedby={describedBy}
			aria-invalid={Boolean(error)}
			name={rest.name}
			required={rest.required}
			maxlength={rest.maxlength}
			placeholder={rest.placeholder}></textarea>
	{:else}
		<input
			{...rest}
			id={fieldId}
			{type}
			class="control"
			bind:value
			aria-describedby={describedBy}
			aria-invalid={Boolean(error)}
		/>
	{/if}
	{#if hint}
		<p id={hintId} class="text-sm text-muted">{hint}</p>
	{/if}
	{#if error}
		<p id={errorId} class="text-sm text-hand-left">{error}</p>
	{/if}
</div>
