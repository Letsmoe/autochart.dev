<!--
@component A part of a side panel under a heading that folds it away. This browser remembers whether it is open.
Tours open the parts that they point at.
-->
<script lang="ts">
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import { onMount, type Snippet } from 'svelte';
	import { isSectionOpen, rememberSection } from '../panelSections';

	interface Props {
		/** What it is remembered by, and the target for tours. */
		id: string;
		title: string;
		/** What is worth knowing while it is closed. */
		note?: string;
		isBeta?: boolean;
		/** Before anybody has opened or closed it. */
		startsOpen?: boolean;
		children: Snippet;
	}

	let { id, title, note = '', isBeta = false, startsOpen = false, children }: Props = $props();

	let isOpen = $state(false);

	onMount(() => {
		isOpen = isSectionOpen(id, startsOpen);
	});

	/** `isOpen` may still be what it was. */
	function remember({ currentTarget }: { currentTarget: HTMLDetailsElement }): void {
		rememberSection(id, currentTarget.open);
	}
</script>

<section aria-label={title} class="border-t border-line" data-tour={id}>
	<details bind:open={isOpen} ontoggle={remember}>
		<!-- The keys belong to the editor, so a click does not move the focus here -->
		<summary
			class="flex cursor-pointer list-none items-center gap-2 py-2.5 font-semibold hover:text-hand-right [&::-webkit-details-marker]:hidden"
			onmousedown={(event) => event.preventDefault()}
		>
			<CaretRightIcon
				weight="bold"
				class={['size-3.5 shrink-0 text-muted transition-transform', isOpen && 'rotate-90']}
				aria-hidden="true"
			/>
			{title}
			{#if isBeta}
				<span class="rounded bg-hand-right/20 px-1.5 text-xs text-hand-right">Beta</span>
			{/if}
			{#if note && !isOpen}
				<span class="ml-auto text-sm font-normal text-muted">{note}</span>
			{/if}
		</summary>
		<div class="flex flex-col gap-3 pt-1 pb-4">
			{@render children()}
		</div>
	</details>
</section>
