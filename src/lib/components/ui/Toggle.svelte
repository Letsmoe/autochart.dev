<!-- @component A checkbox as a key that lights up. Its light has the colour `--level-color`, if there is one. -->
<script lang="ts">
	import type { HTMLLabelAttributes } from 'svelte/elements';

	type Props = HTMLLabelAttributes & {
		label: string;
		checked: boolean;
	};

	let { label, checked = $bindable(), class: extraClass, ...rest }: Props = $props();
</script>

<label class={['toggle glow press menu-text', extraClass]} {...rest}>
	<input type="checkbox" class="sr-only" bind:checked />
	{label}
</label>

<style>
	.toggle {
		--light: var(--level-color, var(--neon-cyan));
		--glow-color: var(--light);
		display: grid;
		place-items: center;
		cursor: pointer;
		user-select: none;
		border-radius: 0.6rem;
		background-color: rgb(4 8 20 / 0.6);
		padding: 0.75rem 0.6rem 0.55rem;
		color: var(--color-muted);
		font-size: 1.35rem;
		white-space: nowrap;
		box-shadow:
			inset 0 0 0 1px rgb(255 255 255 / 0.14),
			inset 0 -3px 0 rgb(255 255 255 / 0.08);
	}

	.toggle:hover {
		color: var(--color-ink);
	}

	.toggle:has(:checked) {
		background-color: color-mix(in srgb, var(--light) 42%, rgb(4 8 20 / 0.7));
		color: white;
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.45),
			inset 0 0 0 1px color-mix(in srgb, var(--light) 80%, transparent),
			inset 0 -3px 0 var(--light),
			0 0 16px -4px var(--light);
	}

	.toggle:has(:focus-visible) {
		outline: 2px solid var(--color-hand-right);
		outline-offset: 2px;
	}
</style>
