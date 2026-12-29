<!-- @component Allows and stops showing a player their progress. The page needs the form action `progress`. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/index.ts';
	import { progressText } from '#lib/shared/rankings/consent.ts';

	interface Props {
		isAllowed: boolean;
	}

	let { isAllowed }: Props = $props();
</script>

<section class="panel" aria-labelledby="progress-heading">
	<h2 id="progress-heading" class="mb-2 text-2xl">Your progress</h2>
	<p class="mb-3 text-sm text-muted">
		{progressText}
		<a href={resolve('legal/privacy')} class="text-link">Privacy</a>
	</p>
	<div class="flex flex-wrap items-center gap-3">
		<form method="post" action="?/progress" {@attach enhance()}>
			{#if isAllowed}
				<input type="hidden" name="allowsProgress" value="no" />
			{:else}
				<input type="hidden" name="allowsProgress" value="yes" />
			{/if}
			<Button type="submit" variant="secondary" size="small">
				{#if isAllowed}Stop{:else}Allow{/if}
			</Button>
		</form>
		{#if isAllowed}
			<a href={resolve('progress')} class="text-link">See it</a>
		{/if}
	</div>
</section>
