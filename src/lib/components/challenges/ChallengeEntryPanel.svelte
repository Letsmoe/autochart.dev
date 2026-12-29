<!-- @component For the owner of a level: entering it into the weekly challenge, or withdrawing it. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import type { EntryChoice } from '#lib/shared/challenges.ts';

	let { choice }: { choice: EntryChoice } = $props();

	let action = $derived.by(() => {
		if (choice.isEntered) return '?/withdrawFromChallenge';
		return '?/enterChallenge';
	});
	let label = $derived.by(() => {
		if (choice.isEntered) return 'Withdraw';
		if (choice.hasOtherEntry) return 'Enter this one instead';
		return 'Enter';
	});
</script>

<section class="panel flex flex-col gap-3" aria-labelledby="entry-heading">
	<h2 id="entry-heading" class="text-2xl">Weekly challenge</h2>
	<p class="break-words">
		<a href={resolve(`challenges/${choice.challengeId}`)} class="text-link">{choice.title}</a>
		{#if choice.isEntered}
			<span class="text-muted">· Entered</span>
		{/if}
	</p>
	<form method="post" {action} {@attach enhance()}>
		<input type="hidden" name="challengeId" value={choice.challengeId} />
		<Button type="submit" variant="secondary" size="small">{label}</Button>
	</form>
</section>
