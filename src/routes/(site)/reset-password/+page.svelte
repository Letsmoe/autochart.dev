<!-- @component Setting a new password, reached through the mailed link. -->
<script lang="ts">
	import { formText } from '#lib/shared/formText.ts';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AccountCard from '#lib/components/site/AccountCard.svelte';
	import { authClient, failureMessage } from '#lib/components/site/authClient.ts';
	import Notice from '#lib/components/site/Notice.svelte';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import { Field } from '#lib/components/ui/index.ts';

	let token = $derived(page.url.searchParams.get('token'));

	async function reset(form: FormData) {
		const { error } = await authClient.resetPassword({
			newPassword: formText(form, 'password'),
			token: String(token)
		});
		if (error) return { error: failureMessage(error) };
		return { success: 'Your password is set. You can sign in with it now.' };
	}
</script>

<AccountCard title="Set a new password">
	{#if token}
		<ScriptForm submitLabel="Save password" submit={reset}>
			<Field
				label="New password"
				name="password"
				type="password"
				hint="At least 10 characters."
				autocomplete="new-password"
				minlength={10}
				required
			/>
		</ScriptForm>
		<p class="mt-4 text-sm"><a href={resolve('sign-in')} class="text-link">Sign in</a></p>
	{:else}
		<Notice kind="error">
			This link does not work any more.
			<a href={resolve('forgot-password')} class="text-link">Ask for a new one.</a>
		</Notice>
	{/if}
</AccountCard>
