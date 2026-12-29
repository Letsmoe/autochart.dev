<!-- @component Text to take along, with a button that copies it. -->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';

	interface Props {
		label: string;
		text: string;
		copyLabel: string;
	}

	let { label, text, copyLabel }: Props = $props();

	const fieldId = $props.id();
	let field: HTMLInputElement;
	let buttonText = $derived(copyLabel);

	async function copy(): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
			buttonText = 'Copied';
		} catch {
			field.select();
			buttonText = 'Press Ctrl+C';
		}
	}
</script>

<div class="flex flex-col gap-1.5">
	<label for={fieldId} class="text-sm font-semibold">{label}</label>
	<span class="flex items-stretch gap-2">
		<input
			bind:this={field}
			id={fieldId}
			readonly
			class="control min-w-0 flex-1"
			value={text}
			onfocus={() => field.select()}
		/>
		<Button variant="secondary" size="small" onclick={copy}>{buttonText}</Button>
	</span>
</div>
