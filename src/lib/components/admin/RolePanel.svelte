<!--
	@component What an account is on the site: an ordinary one, one with limited rights, or a full admin. The page
	needs the action `role`.
-->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Dialog, Select, showToast, Toggle } from '#lib/components/ui/index.ts';
	import {
		aboutAccounts,
		allPermissions,
		completePermissions,
		permissions as permissionTexts,
		roleLabels,
		roles,
		type Permission
	} from '#lib/shared/permissions.ts';

	interface Props {
		accountId: string;
		name: string;
		role: string;
		/** Of a moderator, as saved. */
		permissions: Permission[];
		suspended: boolean;
	}

	let { accountId, name, role, permissions, suspended }: Props = $props();

	const options = roles.map((value) => ({ value, label: roleLabels[value] }));
	const needingAccounts = aboutAccounts.map(
		(permission) => `“${permissionTexts[permission].label}”`
	);

	// Writable: the choice holds until the page loads the account again
	let chosenRole = $derived(role);
	let chosenPermissions = $derived(permissions);
	let shownPermissions = $derived(completePermissions(chosenPermissions));
	let confirming = $state(false);
	let becomesAdmin = $derived(chosenRole === 'admin' && role !== 'admin');

	function choose(permission: Permission, isChosen: boolean): void {
		const others = chosenPermissions.filter((other) => other !== permission);
		if (!isChosen) {
			chosenPermissions = others;
			return;
		}
		chosenPermissions = [...others, permission];
	}

	const tellWhenSaved: SubmitFunction = () => {
		return async ({ result, update }) => {
			confirming = false;
			await update({ reset: false });
			if (result.type === 'success') showToast('Saved.', 'success');
		};
	};
</script>

<section class="panel mt-5" aria-labelledby="role-heading">
	<h2 id="role-heading" class="mb-3 text-2xl">Role</h2>
	{#if suspended && role === 'user'}
		<p class="text-sm text-muted">A suspended account cannot become staff.</p>
	{:else}
		{#if suspended}
			<p class="mb-3 text-sm text-muted">Rights are off while the account is suspended.</p>
		{/if}
		<form
			method="post"
			action="?/role"
			class="flex flex-col gap-4"
			{@attach enhance(tellWhenSaved)}
		>
			<input type="hidden" name="targetId" value={accountId} />
			<Select
				label="What this account may do"
				name="role"
				{options}
				bind:value={chosenRole}
				class="sm:max-w-xs"
			/>
			{#if chosenRole === 'moderator'}
				<fieldset>
					<legend class="mb-2 text-sm font-semibold">Rights</legend>
					<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{#each allPermissions as permission (permission)}
							<li class="flex flex-col gap-1">
								<Toggle
									label={permissionTexts[permission].label}
									bind:checked={
										() => shownPermissions.includes(permission),
										(isChosen) => choose(permission, isChosen)
									}
								/>
								<p class="text-xs text-muted">{permissionTexts[permission].hint}</p>
							</li>
						{/each}
					</ul>
					<p class="mt-3 text-sm text-muted">
						{needingAccounts.join(', ')} also switch on “{permissionTexts.accounts.label}”.
					</p>
				</fieldset>
				{#each shownPermissions as permission (permission)}
					<input type="hidden" name="permission" value={permission} />
				{/each}
			{:else if chosenRole === 'admin'}
				<p class="text-sm">Can do everything, including changing roles.</p>
			{:else}
				<p class="text-sm text-muted">No rights beyond those everybody has.</p>
			{/if}
			<div>
				{#if becomesAdmin}
					<Button size="small" onclick={() => (confirming = true)}>Make full admin…</Button>
				{:else}
					<Button type="submit" size="small">Save role</Button>
				{/if}
			</div>
		</form>
	{/if}
</section>

<Dialog bind:open={confirming} title="Make {name} a full admin?">
	<p class="text-muted">
		They can see and change everything, including the rights of other admins. Only another admin can
		take this back.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (confirming = false)}>Cancel</Button>
		<form method="post" action="?/role" {@attach enhance(tellWhenSaved)}>
			<input type="hidden" name="targetId" value={accountId} />
			<input type="hidden" name="role" value="admin" />
			<input type="hidden" name="confirmed" value="yes" />
			<Button type="submit" variant="danger">Make full admin</Button>
		</form>
	{/snippet}
</Dialog>
