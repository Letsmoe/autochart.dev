<!-- @component A pattern as a tile: its preview and name, which do one thing when pressed, and small buttons. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { PatternContent } from '#lib/shared/patterns.ts';
	import PatternPreview from './PatternPreview.svelte';

	type Props = HTMLButtonAttributes & {
		name: string;
		content: PatternContent;
		/** A second line, such as who made it or its tags. */
		note?: string;
		/** What the press does, for screen readers. */
		action: string;
		buttons?: Snippet;
	};

	let { name, content, note = '', action, buttons, ...rest }: Props = $props();
</script>

<div class="card glow">
	<button
		type="button"
		class="block w-full cursor-pointer text-left"
		aria-label="{action} {name}"
		{...rest}
	>
		<PatternPreview {content} />
		<span class="menu-text flex items-baseline gap-2 px-2 pt-1 pb-0.5">
			<span class="truncate text-xl">{name}</span>
			<span class="truncate text-base text-muted">{note}</span>
		</span>
	</button>
	{#if buttons}
		<div class="absolute top-1 right-1 flex gap-1">{@render buttons()}</div>
	{/if}
</div>

<style>
	.card {
		position: relative;
		overflow: hidden;
		border: 1px solid var(--color-line);
		border-radius: 0.7rem;
		background: linear-gradient(120deg, rgb(255 45 142 / 0.07), rgb(31 208 255 / 0.07));
		background-color: var(--color-night);
	}

	.card:hover {
		border-color: var(--color-hand-right);
	}
</style>
