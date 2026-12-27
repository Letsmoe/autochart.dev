<!-- @component Tells where a change with the handles or fields ends up: in a cue, or in the whole song. -->
<script lang="ts">
	import type { ElementEditing } from '../elements.svelte';

	let { elements }: { elements: ElementEditing } = $props();

	let explanation = $derived.by(() => {
		const { main, target } = elements;
		if (target !== undefined) {
			return `Changes now go to the cue at beat ${Math.round(target.beat * 100) / 100}.`;
		}
		if (!main?.cues?.length) {
			return 'Changes now hold for the whole song.';
		}
		return 'Changes now go to how it is before its first cue.';
	});
</script>

<p class="text-sm text-muted">{explanation}</p>
