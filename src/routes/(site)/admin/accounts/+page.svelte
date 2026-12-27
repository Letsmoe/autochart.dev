<!-- @component Accounts, found by name or mail address. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, Field } from '#lib/components/ui/index.ts';
	import { holdsPermission } from '#lib/shared/permissions.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let searchLabel = $derived.by(() => {
		if (holdsPermission(data.user, 'addresses')) return 'Name or mail address';
		return 'Name';
	});
</script>

<PageTitle title="Accounts" back="/admin" />
<div class="fills grid grid-cols-1">
	<div class="panel flex flex-col">
		<form method="get" class="mb-4 flex shrink-0 flex-wrap items-end gap-x-4 gap-y-3">
			<Field
				label={searchLabel}
				name="search"
				type="search"
				value={data.search}
				class="min-w-64 flex-1"
			/>
			<label class="flex h-11 items-center gap-2 text-sm">
				<input type="checkbox" name="suspended" checked={data.onlySuspended} class="size-4" />
				Only suspended
			</label>
			<Button type="submit" variant="secondary">Find</Button>
		</form>
		<ul class="scroll-box flex flex-col">
			{#each data.accounts as account (account.id)}
				<li class="border-t border-white/8">
					<a
						href={resolve(`admin/accounts/${account.id}`)}
						class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-2 py-2.5 no-underline hover:bg-hand-right/15"
					>
						<strong class="menu-text pt-1 text-2xl">{account.name}</strong>
						{#if account.email}
							<span class="text-sm break-all text-muted">{account.email}</span>
						{/if}
						<span class="ml-auto flex items-center gap-3 text-xs font-semibold">
							{#if account.role === 'admin'}
								<span class="rounded-full bg-hand-right-strong px-2.5 py-0.5">Admin</span>
							{:else if account.role === 'moderator'}
								<span class="rounded-full border border-line px-2.5 py-0.5">Moderator</span>
							{/if}
							{#if account.suspended}
								<span class="rounded-full bg-hand-left-strong px-2.5 py-0.5">Suspended</span>
							{/if}
							<span class="font-normal text-muted">joined {formatAge(account.createdAt)}</span>
						</span>
					</a>
				</li>
			{:else}
				<li class="text-muted">No account found.</li>
			{/each}
		</ul>
	</div>
</div>
