<!-- @component Everybody with rights on the site. Roles are changed on the pages of the accounts. -->
<script lang="ts">
	import ShieldStarIcon from 'phosphor-svelte/lib/ShieldStarIcon';
	import { resolve } from '$app/paths';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { permissions as permissionTexts, roleLabels } from '#lib/shared/permissions.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageTitle title="Team" back="/admin" />
<div class="fills grid grid-cols-1">
	<div class="panel flex flex-col">
		<p class="mb-4 shrink-0 text-sm text-muted">
			To add somebody, find them under
			<a href={resolve('admin/accounts')} class="text-link">Accounts</a> and choose their role.
		</p>
		<ul class="scroll-box flex flex-col">
			{#each data.team as member (member.id)}
				<li class="border-t border-white/8">
					<a
						href={resolve(`admin/accounts/${member.id}`)}
						class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md px-2 py-2.5 no-underline hover:bg-hand-right/15"
					>
						<strong class="menu-text min-w-40 pt-1 text-2xl">{member.name}</strong>
						{#if member.role === 'admin'}
							<span
								class="flex items-center gap-1.5 rounded-full bg-hand-right-strong px-2.5 py-0.5 text-xs font-semibold"
							>
								<ShieldStarIcon weight="bold" class="size-4" aria-hidden="true" />
								{roleLabels.admin}
							</span>
							<span class="text-sm text-muted">Every right</span>
						{:else}
							<span class="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold">
								{roleLabels.moderator}
							</span>
							<span class="flex flex-wrap gap-1.5 text-xs">
								{#each member.permissions as permission (permission)}
									<span class="rounded-full bg-white/8 px-2.5 py-0.5">
										{permissionTexts[permission].label}
									</span>
								{/each}
							</span>
						{/if}
						{#if member.suspended}
							<span class="rounded-full bg-hand-left-strong px-2.5 py-0.5 text-xs font-semibold">
								Suspended, rights are off
							</span>
						{/if}
						{#if member.id === data.user?.id}
							<span class="ml-auto text-xs text-muted">You</span>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	</div>
</div>
