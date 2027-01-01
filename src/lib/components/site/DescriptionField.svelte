<!-- @component A note of a level's maker to players. Only a button until somebody wants to write one. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { Field } from '#lib/components/ui/index.ts';
	import { levelLimits } from '#lib/shared/catalogue.ts';

	let { description = '' }: { description?: string } = $props();

	let isOpen = $state(untrack(() => description !== ''));
	let wasAdded = $state(false);

	function add(): void {
		isOpen = true;
		wasAdded = true;
	}

	/** The button that had the focus is gone. */
	function focusAdded(container: HTMLElement): void {
		if (wasAdded) container.querySelector('textarea')?.focus();
	}
</script>

{#if isOpen}
	<div {@attach focusAdded}>
		<Field
			label="Note"
			name="description"
			multiline
			rows={3}
			maxlength={levelLimits.descriptionLength}
			value={description}
		/>
	</div>
{:else}
	<button type="button" class="text-link self-start text-sm" onclick={add}>Add a note</button>
{/if}
