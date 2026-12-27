<!-- @component Asks a player to take part in the leaderboards. The page needs the form action `agree`. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.ts';
	import {
		consentDetails,
		consentText,
		consentVersion,
		trainingText
	} from '#lib/shared/rankings/consent.ts';

	interface Props {
		participation: { hasAgreed: boolean; isExcluded: boolean };
	}

	let { participation }: Props = $props();
</script>

<section class="panel" aria-labelledby="consent-heading">
	<h2 id="consent-heading" class="mb-2 text-2xl">Leaderboards</h2>
	{#if participation.isExcluded}
		<p class="text-sm text-muted">A moderator has excluded this account from the rankings.</p>
	{:else if participation.hasAgreed}
		<p class="text-sm">
			You take part.
			<a href={resolve('settings/rankings')} class="text-link">Change this in your settings</a>
		</p>
	{:else}
		<form method="post" action="?/agree" class="flex flex-col gap-3" {@attach enhance()}>
			<input type="hidden" name="version" value={consentVersion} />
			<label class="flex items-start gap-3">
				<input type="checkbox" name="agrees" value="yes" class="mt-1" required />
				<span>{consentText}</span>
			</label>
			<label class="flex items-start gap-3">
				<input type="checkbox" name="allowsTraining" value="yes" class="mt-1" />
				<span>{trainingText}</span>
			</label>
			<p class="text-sm text-muted">
				{consentDetails}
				<a href={resolve('legal/privacy')} class="text-link">Privacy</a>
			</p>
			<Button type="submit" size="small" variant="secondary" class="self-start">Take part</Button>
		</form>
	{/if}
</section>
