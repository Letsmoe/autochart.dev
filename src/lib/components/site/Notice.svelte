<!-- @component A highlighted message: information, error, success or warning. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		kind?: 'info' | 'error' | 'success' | 'warning';
		children: Snippet;
	}

	let { kind = 'info', children }: Props = $props();

	const kindClasses = {
		info: 'border-hand-right',
		error: 'border-hand-left',
		success: 'border-success',
		warning: 'border-warning'
	};
</script>

<div role="status" class={['rounded-lg border-l-4 bg-raised px-4 py-3', kindClasses[kind]]}>
	{@render children()}
</div>
