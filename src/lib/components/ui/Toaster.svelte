<!-- @component Shows the messages of `showToast`. Once on every page, through the root layout. -->
<script lang="ts">
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { fly } from 'svelte/transition';
	import Button from './Button.svelte';
	import { dismissToast, toasts, type ToastKind } from './toast.svelte';

	const kindClasses: Record<ToastKind, string> = {
		success: 'border-success',
		error: 'border-hand-left',
		info: 'border-hand-right'
	};
</script>

<div
	role="status"
	aria-live="polite"
	class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2"
>
	{#each toasts as toast (toast.id)}
		<div
			class={[
				'panel pointer-events-auto flex max-w-md items-center gap-4 border-l-4 px-4! py-3!',
				kindClasses[toast.kind]
			]}
			transition:fly={{ x: 40, duration: 180 }}
		>
			<p>{toast.message}</p>
			{#if toast.action}
				<Button
					size="small"
					class="shrink-0"
					href={toast.action.href}
					onclick={() => dismissToast(toast.id)}
				>
					{toast.action.label}
				</Button>
			{/if}
			<button
				type="button"
				class="cursor-pointer text-muted hover:text-ink"
				aria-label="Dismiss"
				onclick={() => dismissToast(toast.id)}
			>
				<XIcon weight="bold" class="size-4" aria-hidden="true" />
			</button>
		</div>
	{/each}
</div>
