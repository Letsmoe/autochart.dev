<!-- @component A form handled in the browser by `submit`, with its outcome above the button. -->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { ButtonVariant } from '#lib/components/ui/variants.ts';
	import Notice from './Notice.svelte';

	/** What `submit` resolves to: an error to show, a confirmation, or nothing. */
	export interface Outcome {
		error?: string;
		success?: string;
	}

	interface Props {
		submitLabel: string;
		submit: (form: FormData) => Promise<Outcome | void>;
		variant?: ButtonVariant;
		/** Whether what the form is for cannot be done at the moment. */
		disabled?: boolean;
		children: Snippet;
	}

	let { submitLabel, submit, variant = 'primary', disabled = false, children }: Props = $props();

	let ready = $state(false);
	let pending = $state(false);
	let outcome = $state<Outcome>({});

	// Until the page is hydrated a submit would be a plain request without the handler
	onMount(() => {
		ready = true;
	});

	async function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		pending = true;
		outcome = {};
		try {
			const result = await submit(form);
			if (result) outcome = result;
		} catch {
			outcome = { error: 'The server could not be reached.' };
		}
		pending = false;
	}
</script>

<form method="post" class="flex flex-col gap-4" onsubmit={handleSubmit}>
	{@render children()}
	{#if outcome.error}
		<Notice kind="error">{outcome.error}</Notice>
	{/if}
	{#if outcome.success}
		<Notice kind="success">{outcome.success}</Notice>
	{/if}
	<Button type="submit" {variant} disabled={!ready || pending || disabled}>{submitLabel}</Button>
</form>
