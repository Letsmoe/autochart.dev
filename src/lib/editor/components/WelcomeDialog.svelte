<!-- @component Tells on the first visit of the editor that generated levels are a beginning, not the result. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import { handmadeShareNeeded } from '#lib/level/index.ts';
	import { wholePercent } from '#lib/shared/percent.ts';

	const seenKey = 'editor-welcome-seen';

	let open = $state(false);

	onMount(() => {
		open = localStorage.getItem(seenKey) === null;
	});

	function remember(): void {
		localStorage.setItem(seenKey, 'yes');
	}

	/** Remembers at the press, because `onclose` only comes after the closing animation. */
	function start(): void {
		remember();
		open = false;
	}
</script>

<Dialog bind:open title="The best part is you" onclose={remember}>
	<div class="grid gap-3">
		<p>
			A generated level is a first draft. Move notes, change the lights, throw out what you don’t
			like.
		</p>
		<p class="text-muted">
			Once {wholePercent(handmadeShareNeeded)}% is edited by hand, the level counts as yours and
			gets recommended more.
		</p>
	</div>
	{#snippet actions()}
		<Button onclick={start}>Let's go</Button>
	{/snippet}
</Dialog>
