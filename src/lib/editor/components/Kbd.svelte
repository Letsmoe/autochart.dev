<!-- @component The key that does the same as the button it is on, or nothing if there is none. -->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import { useHotkeys } from '../hotkeys/hotkeys.svelte';

	interface Props {
		/** An id from `actions.ts`. */
		action: string;
		/** Only the letters, for buttons that are small themselves. */
		plain?: boolean;
		class?: ClassValue;
	}

	let { action, plain = false, class: extraClass }: Props = $props();

	const hotkeys = useHotkeys();

	let label = $derived(hotkeys.labelsOf(action)[0]);
</script>

{#if label}
	<kbd
		aria-hidden="true"
		class={[
			'pointer-events-none font-sans text-[0.65rem] leading-none font-semibold whitespace-nowrap not-italic',
			plain ? 'opacity-60' : 'rounded border border-white/15 bg-night/55 px-1 py-0.5 text-ink/75',
			extraClass
		]}
	>
		{label}
	</kbd>
{/if}
