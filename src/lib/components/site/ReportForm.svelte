<!-- @component Reporting a level, finished or not, saber, shape, pattern, stage, profile or playlist to the moderators, with the way to a copyright notice beside what has files. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import {
		kindNames,
		reportDetailsLength,
		reportReasons,
		type ReportKind
	} from '#lib/shared/catalogue.ts';
	import Notice from './Notice.svelte';
	import Turnstile from './Turnstile.svelte';

	interface Props {
		kind: ReportKind;
		subject: { id: string; title: string };
		/** What exactly the report is about, if that is known already. */
		about?: string;
		turnstileSiteKey?: string;
		/** What the last attempt led to. */
		result: { sent: boolean } | { message: string } | null | undefined;
	}

	let { kind, subject, about = '', turnstileSiteKey, result }: Props = $props();

	let reasonOptions = $derived([
		{ value: '', label: 'Choose a reason' },
		...Object.entries(reportReasons)
			// A profile cannot be broken
			.filter(([value]) => (kind !== 'profile' && kind !== 'playlist') || value !== 'broken')
			.map(([value, label]) => ({ value, label }))
	]);
</script>

<div
	class="room fills mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
>
	<section class="lean-left panel scroll-box" aria-labelledby="about-heading">
		<h2 id="about-heading" class="mb-2 text-2xl break-words">About “{subject.title}”</h2>
		<p class="text-muted">
			A moderator reads your report and decides what happens to the {kindNames[kind]}.
		</p>
		{#if kind === 'profile'}
			<p class="mt-3 text-sm text-muted">
				For the name, picture and bio. Report uploads on their own page.
			</p>
		{:else if kind !== 'playlist' && kind !== 'pattern' && kind !== 'stage'}
			<p class="mt-3 text-sm text-muted">
				Is your work used without permission? Send a
				<a href={resolve(`takedowns/new?${kind}=${subject.id}`)} class="text-link">
					copyright notice
				</a>.
			</p>
		{/if}
	</section>

	<div class="panel scroll-box reading">
		{#if result && 'sent' in result}
			<Notice kind="success">Thank you. A moderator will look at it.</Notice>
		{:else}
			<form
				method="post"
				class="flex flex-col gap-4"
				{@attach enhance(
					() =>
						({ update }) =>
							update({ reset: false })
				)}
			>
				<Select label="Reason" name="reason" options={reasonOptions} value="" required />
				<Field
					label="Details"
					name="details"
					multiline
					value={about}
					maxlength={reportDetailsLength}
				/>
				<Field
					label="Your mail address"
					name="contactAddress"
					type="email"
					hint="Optional."
					autocomplete="email"
				/>
				{#if turnstileSiteKey}
					<!-- A token counts once, so every attempt needs a new check -->
					{#key result}
						<Turnstile siteKey={turnstileSiteKey} />
					{/key}
				{/if}
				{#if result && 'message' in result}
					<Notice kind="error">{result.message}</Notice>
				{/if}
				<Button type="submit">Send report</Button>
			</form>
		{/if}
	</div>
</div>
