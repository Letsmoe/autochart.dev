<!-- @component After the last step of a lesson in the editor: on to the next one, or staying to try more. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import { guidedLessons, type GuidedLesson } from '../guidedLessons.ts';
	import { markDone } from '../progress.ts';

	let { lesson }: { lesson: GuidedLesson } = $props();

	let open = $state(true);

	let next = $derived(guidedLessons[guidedLessons.indexOf(lesson) + 1]);

	onMount(() => markDone(localStorage, lesson.id));
</script>

<Dialog bind:open title="That’s it!">
	<p>
		You can stay and try more. This is only a practice level, so there is nothing you could break.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (open = false)}>Try more</Button>
		{#if next}
			<Button href="{resolve('/editor')}?lesson={next.id}" data-sveltekit-reload>
				Next lesson
			</Button>
		{:else}
			<Button href="{resolve('/(site)/learn')}#your-turn" data-sveltekit-reload>
				Your own song
			</Button>
		{/if}
	{/snippet}
</Dialog>
