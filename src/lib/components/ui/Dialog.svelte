<!-- @component A window over the page that has to be answered or closed first. -->
<script lang="ts">
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';

	interface Props {
		open?: boolean;
		title: string;
		children: Snippet;
		actions?: Snippet;
		onclose?: () => void;
		/** Its width. */
		class?: string;
	}

	let {
		open = $bindable(false),
		title,
		children,
		actions,
		onclose,
		class: widthClass = 'w-[min(32rem,calc(100vw-2rem))]'
	}: Props = $props();

	const titleId = $props.id();

	function syncWithOpen(dialog: HTMLDialogElement) {
		if (open && !dialog.open) {
			dialog.showModal();
		}
		if (!open && dialog.open) {
			dialog.close();
		}
	}

	function handleClose() {
		open = false;
		onclose?.();
	}
</script>

<dialog
	{@attach syncWithOpen}
	aria-labelledby={titleId}
	onclose={handleClose}
	class={['panel m-auto text-ink backdrop:bg-night/80', widthClass]}
>
	<div class="mb-3 flex items-start justify-between gap-4">
		<h2 id={titleId} class="text-lg">{title}</h2>
		<Button variant="ghost" size="small" aria-label="Close" onclick={() => (open = false)}>
			<XIcon weight="bold" class="size-4" aria-hidden="true" />
		</Button>
	</div>
	{@render children()}
	{#if actions}
		<div class="mt-5 flex flex-wrap justify-end gap-2">{@render actions()}</div>
	{/if}
</dialog>
