<!-- @component The copyright notice form, usable without an account. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import Statement from '#lib/components/site/Statement.svelte';
	import StepList from '#lib/components/site/StepList.svelte';
	import Turnstile from '#lib/components/site/Turnstile.svelte';
	import { Button, Field, Select } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let steps = $derived([
		{
			title: 'Fill in the notice',
			text: 'Name the work, the level, saber or shape, and yourself.'
		},
		{
			title: 'Confirm it',
			text: `Follow the link we mail you within ${data.confirmHours} hours. Until then nothing happens.`
		},
		{
			title: 'It goes down',
			text: 'A complete and confirmed notice takes the level, saber or shape down automatically.'
		}
	]);

	const roles = [
		{ value: 'owner', label: 'I hold the rights myself' },
		{ value: 'agent', label: 'I act for the person or company holding them' }
	];
</script>

<PageTitle title="Copyright notice" />

<div
	class="room fills mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
>
	<section class="lean-left panel scroll-box" aria-labelledby="steps-heading">
		<h2 id="steps-heading" class="mb-1 text-2xl">How it works</h2>
		<p class="mb-4 text-sm text-muted">For rights holders anywhere. No account is needed.</p>
		<StepList {steps} />
	</section>

	<div class="panel scroll-box reading">
		{#if form && 'sent' in form}
			<Notice kind="success">
				Check your mail and confirm the notice within {data.confirmHours} hours. Until then nothing happens.
			</Notice>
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
				<h2 class="text-lg font-bold">The work and where it is used</h2>
				<Field
					label="Address of the level, saber or shape"
					name="subjectAddress"
					value={data.subjectAddress}
					hint="The address of its page."
					required
				/>
				<Field
					label="Which work is used"
					name="work"
					multiline
					hint="For example title and author of the song or the model."
					maxlength={2000}
					required
				/>
				<Field
					label="Where the original can be found (optional)"
					name="workReference"
					maxlength={500}
				/>
				<Field
					label="Why the use is not allowed"
					name="reason"
					multiline
					maxlength={2000}
					required
				/>

				<h2 class="text-lg font-bold">You</h2>
				<Field label="Full name" name="name" autocomplete="name" maxlength={200} required />
				<Field
					label="Organisation (optional)"
					name="organisation"
					autocomplete="organization"
					maxlength={200}
				/>
				<Select label="Your role" name="actingFor" options={roles} value="owner" />
				<Field label="Postal address" name="address" multiline rows={3} maxlength={500} required />
				<Field label="Country" name="country" autocomplete="country-name" required />
				<Field label="Mail address" name="email" type="email" autocomplete="email" required />
				<Field label="Telephone (optional)" name="phone" type="tel" autocomplete="tel" />
				<p class="text-sm text-muted">
					The uploader sees your name, or your organisation’s if you give one, the work and the
					reason. Your addresses and telephone number are not passed on. The
					<a href={resolve('legal/privacy#notices')} class="text-link">privacy notice</a> says how long
					everything is kept.
				</p>

				<h2 class="text-lg font-bold">Statements</h2>
				<Statement name="goodFaith" text={data.statements.goodFaith} />
				<Statement name="accuracy" text={data.statements.accuracy} />
				<Statement name="completeness" text={data.statements.completeness} />
				<p class="text-sm text-muted">
					Fair use and similar exceptions can allow a use without permission; please consider them
					first. Whoever knowingly sends a false notice can be liable for the damage, including
					lawyers’ fees (17 U.S.C. 512(f)).
				</p>
				<Field
					label="Signature"
					name="signature"
					hint="Type your full name. It counts as your electronic signature."
					required
				/>
				{#if data.turnstileSiteKey}
					<!-- A token counts once, so every attempt needs a new check -->
					{#key form}
						<Turnstile siteKey={data.turnstileSiteKey} />
					{/key}
				{/if}
				{#if form && 'message' in form}
					<Notice kind="error">{form.message}</Notice>
				{/if}
				<Button type="submit">Send notice</Button>
			</form>
		{/if}
	</div>
</div>
