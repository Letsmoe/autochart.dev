<!-- @component A button, or a link that looks like one. The filled ones look like notes and can be sliced. -->
<script lang="ts" module>
	import type { ButtonSize, ButtonVariant } from './variants';

	/** `note` and its colours are in `layout.css`. */
	const variantClasses: Record<ButtonVariant, string> = {
		primary: 'note note-blue',
		secondary:
			'rounded-md border border-white/12 bg-raised/60 text-ink backdrop-blur-md group-enabled/button:group-hover/button:border-hand-right group-[a]/button:group-hover/button:border-hand-right',
		danger: 'note note-red',
		ghost: 'rounded-md text-muted group-hover/button:bg-raised/70 group-hover/button:text-ink'
	};

	const sizeClasses: Record<ButtonSize, string> = {
		small: 'min-h-8 px-3 text-lg',
		medium: 'note-marked min-h-11 px-6 text-2xl'
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { sliceable } from '#lib/slicing/sliceable.ts';

	type Props = HTMLButtonAttributes &
		HTMLAnchorAttributes & {
			variant?: ButtonVariant;
			size?: ButtonSize;
			children: Snippet;
		};

	let {
		variant = 'primary',
		size = 'medium',
		href,
		type = 'button',
		class: extraClass,
		children,
		...rest
	}: Props = $props();

	let classes = $derived([
		'group/button glow press-inside inline-grid cursor-pointer rounded-md no-underline select-none',
		'disabled:cursor-not-allowed disabled:opacity-50',
		extraClass
	]);
	let slicing = $derived.by(() => {
		if (variant === 'primary') return sliceable('right');
		if (variant === 'danger') return sliceable('left');
		return undefined;
	});
</script>

{#snippet face()}
	<span
		data-face
		class={[
			'menu-text flex items-center justify-center gap-2 pt-0.5',
			variantClasses[variant],
			sizeClasses[size]
		]}
	>
		{@render children()}
	</span>
{/snippet}

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass the address -->
	<a {href} class={classes} {...rest} {@attach slicing}>{@render face()}</a>
{:else}
	<button {type} class={classes} {...rest} {@attach slicing}>{@render face()}</button>
{/if}
