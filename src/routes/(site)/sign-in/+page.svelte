<!-- @component Signing in, by password or through another service. -->
<script lang="ts">
	import { formText } from '#lib/shared/formText.ts';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import { authClient, failureMessage } from '#lib/components/site/authClient.ts';
	import { nextAddress } from '#lib/components/site/nextAddress.ts';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import SocialSignIn from '#lib/components/site/SocialSignIn.svelte';
	import { Field } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	async function signIn(form: FormData) {
		const { error } = await authClient.signIn.email({
			email: formText(form, 'email'),
			password: formText(form, 'password'),
			// Once signed in, `authClient` leads there by itself
			callbackURL: nextAddress(page.url.searchParams)
		});
		if (error) return { error: failureMessage(error) };
	}
</script>

<AccountCard way="sign-in" title="Welcome back">
	<SocialSignIn providers={data.signInProviders} />
	<ScriptForm submitLabel="Sign in" submit={signIn}>
		<Field label="Mail address" name="email" type="email" autocomplete="email" required />
		<Field
			label="Password"
			name="password"
			type="password"
			autocomplete="current-password"
			required
		/>
	</ScriptForm>
	<p class="mt-4 text-center text-sm">
		<a href={resolve('forgot-password')} class="text-link">Forgot your password?</a>
	</p>
</AccountCard>
