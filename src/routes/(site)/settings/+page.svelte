<!-- @component Account settings: display name, mail address, password and deletion. -->
<script lang="ts">
	import { formText } from '#lib/shared/formText.ts';
	import { resolve } from '$app/paths';
	import { goto, invalidateAll } from '$app/navigation';
	import { authClient, failureMessage } from '#lib/components/site/authClient.ts';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import ScriptForm from '#lib/components/site/ScriptForm.svelte';
	import StrikeList from '#lib/components/site/StrikeList.svelte';
	import { Button, Dialog, Field, showToast } from '#lib/components/ui/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let confirmingDeletion = $state(false);

	async function changeName(form: FormData) {
		const { error } = await authClient.updateUser({ name: formText(form, 'name') });
		if (error) return { error: failureMessage(error) };
		await invalidateAll();
		return { success: 'Saved.' };
	}

	async function changeEmail(form: FormData) {
		const { error } = await authClient.changeEmail({
			newEmail: formText(form, 'email'),
			callbackURL: '/email-confirmed'
		});
		if (error) return { error: failureMessage(error) };
		return { success: 'Check your current inbox to approve the change.' };
	}

	async function changePassword(form: FormData) {
		const { error } = await authClient.changePassword({
			currentPassword: formText(form, 'currentPassword'),
			newPassword: formText(form, 'newPassword'),
			revokeOtherSessions: true
		});
		if (error) return { error: failureMessage(error) };
		return { success: 'Your password is changed. Other devices were signed out.' };
	}

	async function deleteAccount(form: FormData) {
		let proof = {};
		if (data.account.hasPassword) {
			proof = { password: formText(form, 'password') };
		}
		const { error } = await authClient.deleteUser(proof);
		if (error) return { error: failureMessage(error) };
		showToast('Your account and your levels are deleted.', 'success');
		await goto(resolve('/(site)'), { refreshAll: true });
	}
</script>

<PageTitle title="Account settings" back={`/users/${data.account.id}`} />
{#if data.isNew}
	<div class="mb-5 max-w-xl">
		<Notice kind="success">
			Welcome! Everyone can see your display name, so choose the one you want to be known by.
		</Notice>
	</div>
{/if}
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:45%] [--lean:14deg] lg:grid-cols-3 fit:pb-6"
>
	<div class="lean-left scroll-box flex flex-col gap-5">
		<section class="panel" aria-labelledby="name-heading">
			<h2 id="name-heading" class="mb-3 text-2xl">Display name</h2>
			<ScriptForm submitLabel="Save name" submit={changeName}>
				<Field label="Display name" name="name" value={data.account.name} maxlength={40} required />
			</ScriptForm>
		</section>
		{#if data.strikes.list.length > 0}
			<section class="panel" aria-labelledby="strikes-heading">
				<h2 id="strikes-heading" class="mb-3 text-2xl">Strikes</h2>
				<StrikeList strikes={data.strikes} />
			</section>
		{/if}
	</div>

	<section class="panel scroll-box" aria-labelledby="password-heading">
		<h2 id="password-heading" class="mb-3 text-2xl">Password</h2>
		{#if data.account.hasPassword}
			<ScriptForm submitLabel="Change password" submit={changePassword}>
				<Field
					label="Current password"
					name="currentPassword"
					type="password"
					autocomplete="current-password"
					required
				/>
				<Field
					label="New password"
					name="newPassword"
					type="password"
					autocomplete="new-password"
					minlength={10}
					required
				/>
			</ScriptForm>
		{:else}
			<p class="text-sm text-muted">
				You sign in through another service. To also sign in with a password,
				<a href={resolve('forgot-password')} class="text-link">have a link sent to you</a>.
			</p>
		{/if}
	</section>

	<div class="lean-right scroll-box flex flex-col gap-5">
		<section class="panel" aria-labelledby="email-heading">
			<h2 id="email-heading" class="mb-3 text-2xl">Mail address</h2>
			<p class="mb-3 text-sm text-muted">Now: {data.account.email}</p>
			<ScriptForm submitLabel="Change address" submit={changeEmail}>
				<Field label="New mail address" name="email" type="email" autocomplete="email" required />
			</ScriptForm>
		</section>

		<section class="panel" aria-labelledby="delete-heading">
			<h2 id="delete-heading" class="mb-3 text-2xl">Delete account</h2>
			<p class="mb-3 text-sm text-muted">Removes your account and all your levels for good.</p>
			<Button variant="danger" onclick={() => (confirmingDeletion = true)}>
				Delete my account
			</Button>
		</section>
	</div>
</div>

<Dialog bind:open={confirmingDeletion} title="Delete your account?">
	<ScriptForm submitLabel="Delete for good" variant="danger" submit={deleteAccount}>
		{#if data.account.hasPassword}
			<Field
				label="Your password"
				name="password"
				type="password"
				autocomplete="current-password"
				required
			/>
		{:else}
			<p>This cannot be undone.</p>
		{/if}
	</ScriptForm>
</Dialog>
