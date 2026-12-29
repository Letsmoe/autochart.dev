<!-- @component Tells that a level can no longer be edited together, or watched, here, and closes it. -->
<script lang="ts">
	import { Button, Dialog } from '#lib/components/ui/index.ts';

	interface Props {
		/** Empty as long as it can. */
		message: string;
		title?: string;
		onclose: () => void;
	}

	let { message, title = 'Edit together', onclose }: Props = $props();
</script>

<Dialog bind:open={() => message !== '', () => {}} {title} {onclose}>
	<p>{message}</p>
	{#snippet actions()}
		<Button onclick={onclose}>Close</Button>
	{/snippet}
</Dialog>
