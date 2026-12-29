<!-- @component Taking part in the leaderboards, being suggested as a friend, and the activity log. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import ProgressConsent from '#lib/components/rankings/ProgressConsent.svelte';
	import RankingConsent from '#lib/components/rankings/RankingConsent.svelte';
	import { formatDate } from '#lib/components/site/formatting.ts';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Dialog, Select } from '#lib/components/ui/index.ts';
	import {
		consentText,
		difficultyText,
		hintsText,
		trainingText
	} from '#lib/shared/rankings/consent.ts';
	import { countries } from '#lib/shared/rankings/countries.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let isLeaving = $state(false);
	let country = $derived(data.participation.country || '');

	const countryOptions = [
		{ value: '', label: 'Not shown' },
		...countries.map(({ code, name }) => ({ value: code, label: name }))
	];
</script>

<PageTitle title="Rankings and privacy" back="/settings" />
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:42%] [--lean:8deg] lg:grid-cols-2 fit:pb-6"
>
	<div class="lean-left scroll-box flex flex-col gap-5">
		{#if data.participation.isExcluded || !data.participation.hasAgreed}
			<RankingConsent participation={data.participation} />
		{/if}
		{#if data.participation.hasAgreed}
			<section class="panel" aria-labelledby="agreed-heading">
				<h2 id="agreed-heading" class="mb-2 text-2xl">Leaderboards</h2>
				<p class="mb-2">You take part. You agreed to this:</p>
				<p class="mb-2">“{consentText}”</p>
				<p class="mb-3 text-sm text-muted">
					On {formatDate(String(data.participation.agreedAt))} UTC
				</p>
				<Button variant="danger" size="small" onclick={() => (isLeaving = true)}>
					Leave the leaderboards
				</Button>
			</section>
			<section class="panel" aria-labelledby="training-heading">
				<h2 id="training-heading" class="mb-2 text-2xl">Recordings</h2>
				<p class="mb-3 text-sm text-muted">{trainingText}</p>
				<form method="post" action="?/training" {@attach enhance()}>
					<input
						type="hidden"
						name="allowsTraining"
						value={data.participation.allowsTraining ? 'no' : 'yes'}
					/>
					<Button type="submit" variant="secondary" size="small">
						{data.participation.allowsTraining ? 'Stop' : 'Allow'}
					</Button>
				</form>
			</section>
			<section class="panel" aria-labelledby="difficulty-heading">
				<h2 id="difficulty-heading" class="mb-2 text-2xl">Right for you</h2>
				<p class="mb-3 text-sm text-muted">{difficultyText}</p>
				<form method="post" action="?/difficulty" {@attach enhance()}>
					<input
						type="hidden"
						name="allowsDifficultyAdvice"
						value={data.participation.allowsDifficultyAdvice ? 'no' : 'yes'}
					/>
					<Button type="submit" variant="secondary" size="small">
						{data.participation.allowsDifficultyAdvice ? 'Switch off' : 'Switch on'}
					</Button>
				</form>
			</section>
			<ProgressConsent isAllowed={data.participation.allowsProgress} />
			<section class="panel" aria-labelledby="hints-heading">
				<h2 id="hints-heading" class="mb-2 text-2xl">Level hints</h2>
				<p class="mb-3 text-sm text-muted">{hintsText}</p>
				<form method="post" action="?/hints" {@attach enhance()}>
					<input
						type="hidden"
						name="allowsHints"
						value={data.participation.allowsHints ? 'no' : 'yes'}
					/>
					<Button type="submit" variant="secondary" size="small">
						{data.participation.allowsHints ? 'Stop' : 'Allow'}
					</Button>
				</form>
			</section>
			<section class="panel" aria-labelledby="country-heading">
				<h2 id="country-heading" class="mb-2 text-2xl">Country</h2>
				<p class="mb-3 text-sm text-muted">Optional. Everyone can see it.</p>
				<form method="post" action="?/country" class="flex items-end gap-3" {@attach enhance()}>
					<Select
						label="Country"
						name="country"
						options={countryOptions}
						bind:value={country}
						class="grow"
					/>
					<Button type="submit" variant="secondary" size="small">Save</Button>
				</form>
			</section>
		{/if}
	</div>

	<div class="lean-right scroll-box flex flex-col gap-5">
		{#if data.links.length > 0}
			<section class="panel" aria-labelledby="links-heading">
				<h2 id="links-heading" class="mb-2 text-2xl">Your dare links</h2>
				<ul class="flex flex-col gap-2">
					{#each data.links as link (link.code)}
						<li class="flex items-center justify-between gap-3">
							<a href={resolve(`beat/${link.code}`)} class="min-w-0 truncate no-underline">
								{link.levelTitle}
								<span class="text-sm text-muted">
									· {link.difficulty} · {link.score.toLocaleString('en')}
								</span>
							</a>
							<form method="post" action="?/switchOffLink" {@attach enhance()}>
								<input type="hidden" name="code" value={link.code} />
								<Button type="submit" variant="ghost" size="small">Switch off</Button>
							</form>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<section class="panel" aria-labelledby="suggestions-heading">
			<h2 id="suggestions-heading" class="mb-2 text-2xl">Friend suggestions</h2>
			<p class="mb-3 text-sm text-muted">
				{#if data.isSuggested}
					Players like you may see you as a suggestion.
				{:else}
					You are not suggested.
				{/if}
			</p>
			<form method="post" action="?/suggestions" {@attach enhance()}>
				<input type="hidden" name="isSuggested" value={data.isSuggested ? 'no' : 'yes'} />
				<Button type="submit" variant="secondary" size="small">
					{data.isSuggested ? 'Do not suggest me' : 'Suggest me again'}
				</Button>
			</form>
		</section>
		<section class="panel" aria-labelledby="activity-heading">
			<h2 id="activity-heading" class="mb-2 text-2xl">Activity log</h2>
			<p class="mb-3 text-sm text-muted">
				{#if data.objectsToActivity}
					You have objected. Nothing is recorded.
				{:else}
					We keep what you do here for 90 days to improve the site and notice misuse. You have the
					right to object.
				{/if}
				<a href={resolve('legal/privacy')} class="text-link">More about it</a>
			</p>
			<form method="post" action="?/activity" {@attach enhance()}>
				<input type="hidden" name="objects" value={data.objectsToActivity ? 'no' : 'yes'} />
				<Button type="submit" variant="ghost" size="small">
					{data.objectsToActivity ? 'Allow it again' : 'Object and delete my log'}
				</Button>
			</form>
		</section>
	</div>
</div>

<Dialog bind:open={isLeaving} title="Leave the leaderboards?">
	<p class="mb-4">Your scores leave every board and your recordings are deleted for good.</p>
	<form
		method="post"
		action="?/withdraw"
		class="flex justify-end"
		{@attach enhance(() => {
			isLeaving = false;
		})}
	>
		<Button type="submit" variant="danger">Leave and delete</Button>
	</form>
</Dialog>
