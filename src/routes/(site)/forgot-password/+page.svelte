<!-- @component Asking for a link to set a new password. -->
<script lang="ts">
	import { formText } from '#lib/shared/formText.ts';
	import { resolve } from '$app/paths';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import { authClient, failureMessage } from '#lib/components/site/authClient.ts';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import { Field } from '#lib/components/ui/index.ts';

	async function requestLink(form: FormData) {
		const { error } = await authClient.requestPasswordReset({
			email: formText(form, 'email'),
			redirectTo: '/reset-password'
		});
		if (error) return { error: failureMessage(error) };
		return { success: 'If there is an account for that address, we have sent it a link.' };
	}
</script>

<AccountCard title="Forgot your password?" intro="We send you a link to set a new one.">
	<ScriptForm submitLabel="Send link" submit={requestLink}>
		<Field label="Mail address" name="email" type="email" autocomplete="email" required />
	</ScriptForm>
	<p class="mt-4 text-center text-sm">
		<a href={resolve('sign-in')} class="text-link">Back to sign in</a>
	</p>
</AccountCard>
