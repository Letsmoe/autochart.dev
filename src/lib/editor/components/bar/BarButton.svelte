<!-- @component A button on a floating bar: a symbol, or words for what matters most, with its hotkey below. -->
<script lang="ts">
	import type { IconComponentProps } from 'phosphor-svelte';
	import type { Component } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { useHotkeys } from '../../hotkeys/hotkeys.svelte';
	import Kbd from '../Kbd.svelte';

	type Props = HTMLButtonAttributes & {
		label: string;
		/** Without one the label is written out. */
		icon?: Component<IconComponentProps>;
		/** A word or two below the symbol, where the hotkey is shown otherwise. */
		caption?: string;
		/** An id from `actions.ts`, for its hotkey. */
		action?: string;
		/** Stands out in this colour. */
		tone?: 'cyan' | 'pink';
	};

	let { label, icon: Icon, caption, action, tone, title = label, ...rest }: Props = $props();

	const hotkeys = useHotkeys();

	let iconLabel = $derived(Icon && label);
	let hint = $derived.by(() => {
		if (action === undefined || caption === undefined) {
			return title;
		}
		return [title, ...hotkeys.labelsOf(action).slice(0, 1)].join(' · ');
	});
</script>

<button
	type="button"
	{...rest}
	class={['bar-button glow press', tone && 'main', tone === 'pink' && 'glow-pink']}
	aria-label={iconLabel}
	title={hint}
>
	{#if Icon}
		<Icon weight="bold" class="size-5" aria-hidden="true" />
	{:else}
		<span>{label}</span>
	{/if}
	{#if caption}
		<span class="text-[0.7rem] leading-none text-muted" aria-hidden="true">{caption}</span>
	{:else if action}
		<Kbd {action} plain />
	{/if}
</button>

<style>
	.bar-button {
		display: flex;
		min-width: 2.6rem;
		min-height: 2.6rem;
		cursor: pointer;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.2rem;
		border-radius: 0.55rem;
		padding: 0.25rem 0.5rem;
		color: var(--color-ink);
	}

	.bar-button:hover,
	.bar-button[aria-expanded='true'],
	.bar-button[aria-pressed='true'] {
		background-color: rgb(255 255 255 / 0.1);
	}

	.bar-button.main {
		background-color: color-mix(in srgb, var(--glow-color) 24%, transparent);
		padding-inline: 0.85rem;
		font-weight: 600;
	}

	.bar-button.main:hover {
		background-color: color-mix(in srgb, var(--glow-color) 38%, transparent);
	}
</style>
