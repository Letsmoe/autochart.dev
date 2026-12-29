<!-- @component One of the small buttons over a stage's picture. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		onclick: () => void;
		children: Snippet;
	}

	let { label, onclick, children }: Props = $props();
</script>

<button
	type="button"
	class="glow press grid size-7 cursor-pointer place-items-center rounded-md bg-raised/80"
	aria-label={label}
	title={label}
	{onclick}
>
	{@render children()}
</button>
