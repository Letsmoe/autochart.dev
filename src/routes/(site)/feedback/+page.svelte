<!-- @component Suggestions and problems: the form, and what became of the ones sent so far. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { track } from '#lib/analytics/analytics.ts';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import Turnstile from '#lib/components/site/Turnstile.svelte';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import {
		feedbackKinds,
		feedbackLimits,
		feedbackStates,
		type FeedbackEntry
	} from '#lib/shared/feedback.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const kindOptions = Object.entries(feedbackKinds).map(([value, label]) => ({ value, label }));
	const stateClasses: Record<FeedbackEntry['state'], string> = {
		open: 'bg-white/10 text-muted',
		planned: 'bg-hand-right/20 text-hand-right',
		done: 'bg-success/20 text-success'
	};

	let kind = $state('suggestion');
	let sentAddress = $derived.by(() => {
		if (form && 'address' in form) return form.address;
		return undefined;
	});
	let detailsHint = $derived.by(() => {
		if (kind === 'problem') return 'What did you do, what happened, and what did you expect?';
		return 'What would you like, and what for?';
	});
</script>

<PageTitle title="Feedback" />

<div
	class="room fills mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:9deg] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="lean-left panel scroll-box reading">
		{#if sentAddress}
			<div class="flex flex-col items-start gap-4">
				<Notice kind="success">
					Thank you! Your feedback is now
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an address on GitHub -->
					<a href={sentAddress} class="text-link" rel="external">on GitHub</a>. Answers appear
					there.
				</Notice>
				<Button href="/feedback" variant="secondary" size="small" data-sveltekit-reload>
					Send something else
				</Button>
			</div>
		{:else}
			<form
				method="post"
				class="flex flex-col gap-4"
				{@attach enhance(() => async ({ result, update }) => {
					if (result.type === 'success') track('feedback sent', { kind });
					await update({ reset: false });
				})}
			>
				<Select label="What is it?" name="kind" options={kindOptions} bind:value={kind} />
				<Field
					label="In short"
					name="title"
					required
					minlength={feedbackLimits.shortestTitle}
					maxlength={feedbackLimits.titleLength}
				/>
				<Field
					label="Details"
					name="details"
					multiline
					rows={5}
					required
					maxlength={feedbackLimits.detailsLength}
					hint={detailsHint}
				/>
				{#if kind === 'problem'}
					<label class="flex items-center gap-2 text-sm">
						<input type="checkbox" name="tellBrowser" checked />
						Also tell which browser and system I use
					</label>
				{/if}
				<p class="text-sm text-muted">
					Everybody can read this on GitHub, so leave out names, mail addresses and passwords. We do
					not add who sent it.
				</p>
				{#if data.turnstileSiteKey}
					<!-- A token counts once, so every attempt needs a new check -->
					{#key form}
						<Turnstile siteKey={data.turnstileSiteKey} />
					{/key}
				{/if}
				{#if form && 'message' in form}
					<Notice kind="error">{form.message}</Notice>
				{/if}
				<Button type="submit">Send</Button>
			</form>
		{/if}
	</div>

	<section class="lean-right panel scroll-box" aria-labelledby="sent-heading">
		<h2 id="sent-heading" class="mb-3 text-2xl">Sent so far</h2>
		{#if data.entries.length === 0}
			<p class="text-muted">Nothing yet. Yours could be the first.</p>
		{:else}
			<ul>
				{#each data.entries as entry (entry.number)}
					<li class="border-t border-line first:border-t-0">
						<!-- eslint-disable svelte/no-navigation-without-resolve -- an address on GitHub -->
						<a
							href={entry.address}
							rel="external"
							class="flex items-center gap-3 rounded-md px-1 py-2.5 hover:bg-raised"
						>
							<span class="min-w-0 grow">
								<span class="block break-words">{entry.title}</span>
								<span class="text-xs text-muted">{feedbackKinds[entry.kind]}</span>
							</span>
							<span
								class={[
									'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold',
									stateClasses[entry.state]
								]}
							>
								{feedbackStates[entry.state]}
							</span>
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
