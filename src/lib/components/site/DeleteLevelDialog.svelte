<!-- @component Asks the owner of a level whether to delete it, and does so. -->
<script lang="ts">
	import { Button, Dialog, showToast } from '#lib/components/ui/index.ts';
	import { send } from './siteRequest';

	interface OwnLevel {
		id: string;
		title: string;
	}

	interface Props {
		/** Open while there is one. */
		level: OwnLevel | undefined;
		ondeleted: (level: OwnLevel) => void;
	}

	let { level = $bindable(), ondeleted }: Props = $props();

	let deleting = $state(false);

	async function remove(): Promise<void> {
		if (level === undefined) return;
		const deleted = level;
		deleting = true;
		const response = await send('DELETE', `/api/levels/${deleted.id}`);
		deleting = false;
		if (!response) return;
		level = undefined;
		showToast(`“${deleted.title}” is deleted.`, 'success');
		ondeleted(deleted);
	}
</script>

<Dialog bind:open={() => level !== undefined, () => (level = undefined)} title="Delete this level?">
	<p class="text-muted">
		“{level?.title}”, its scores, ratings and comments are removed for good.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (level = undefined)}>Keep it</Button>
		<Button variant="danger" disabled={deleting} onclick={remove}>Delete</Button>
	{/snippet}
</Dialog>
