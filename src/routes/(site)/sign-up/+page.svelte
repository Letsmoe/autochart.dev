<!-- @component Creating an account, by mail address or through another service. -->
<script lang="ts">
	import { formText } from '#lib/shared/formText.ts';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import { authClient, failureMessage } from '#lib/components/site/authClient.ts';
	import { withNext } from '#lib/components/site/nextAddress.ts';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import SocialSignIn from '#lib/components/site/SocialSignIn.svelte';
	import Turnstile from '#lib/components/site/Turnstile.svelte';
	import { Field } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let attempts = $state(0);

	async function signUp(form: FormData) {
		if (formText(form, 'password') !== formText(form, 'repeatedPassword')) {
			return { error: 'The passwords do not match.' };
		}
		const headers: Record<string, string> = {};
		const token = form.get('cf-turnstile-response');
		if (typeof token === 'string') headers['x-captcha-response'] = token;
		const { error } = await authClient.signUp.email(
			{
				name: formText(form, 'name'),
				email: formText(form, 'email'),
				password: formText(form, 'password'),
				callbackURL: withNext('/email-confirmed', page.url.searchParams)
			},
			{ headers }
		);
		attempts += 1;
		if (error) return { error: failureMessage(error) };
		return { success: 'Check your inbox: we sent a link to confirm your address.' };
	}
</script>

<AccountCard
	way="sign-up"
	title="Create your account"
	intro="Publish your levels and rate those of others."
>
	<SocialSignIn providers={data.signInProviders} />
	<ScriptForm submitLabel="Create account" submit={signUp}>
		<Field
			label="Display name"
			name="name"
			hint="Shown next to your levels."
			autocomplete="nickname"
			maxlength={40}
			required
		/>
		<Field label="Mail address" name="email" type="email" autocomplete="email" required />
		<div class="grid gap-4 sm:grid-cols-2">
			<Field
				label="Password"
				name="password"
				type="password"
				hint="At least 10 characters."
				autocomplete="new-password"
				minlength={10}
				required
			/>
			<Field
				label="Repeat password"
				name="repeatedPassword"
				type="password"
				autocomplete="new-password"
				minlength={10}
				required
			/>
		</div>
		{#if data.turnstileSiteKey}
			<!-- A token counts once, so every attempt needs a new check -->
			{#key attempts}
				<Turnstile siteKey={data.turnstileSiteKey} />
			{/key}
		{/if}
	</ScriptForm>
	<p class="mt-4 text-sm text-muted">
		By joining, in whichever way, you accept the
		<a href={resolve('legal/terms')} class="text-link">terms</a> and confirm that you are at least
		16. The <a href={resolve('legal/privacy')} class="text-link">privacy notice</a> says what is stored.
	</p>
</AccountCard>
