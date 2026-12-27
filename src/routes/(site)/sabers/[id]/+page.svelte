<!-- @component A saber's page: the saber in 3D and in any colours, who made it, and what can be done with it. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import SaberColorFields from '#lib/components/sabers/SaberColorFields.svelte';
	import SaberOwnerPanel from '#lib/components/sabers/SaberOwnerPanel.svelte';
	import SaberViewer from '#lib/components/sabers/SaberViewer.svelte';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let saber = $derived(data.saber);
	let title = $derived(data.design?.title || saber?.title || '');
	let description = $derived(data.design?.description || saber?.description || '');
	let choice = $derived.by((): SaberChoice => {
		if (saber) return { source: 'published', id: saber.id };
		return { source: 'own', id: data.design?.id || '' };
	});
</script>

<PageTitle {title} back="/sabers" />

{#if saber?.takenDown}
	<div class="mb-4">
		<Notice kind="warning">This saber is taken down after a copyright notice.</Notice>
	</div>
{:else if saber && saber.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this saber to “{saber.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<div
	class="room fills grid items-start gap-6 [--eye-height:45%] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="panel flex min-w-0 flex-col gap-3 p-3!">
		<SaberViewer saber={choice} class="aspect-[1.9]" />
		<SaberColorFields />
	</div>

	<aside class="lean-right scroll-box flex min-w-0 flex-col gap-4 [--lean:8deg]">
		<section class="panel flex flex-col gap-3" aria-label="About this saber">
			{#if saber}
				<p>
					by
					<a href={resolve(`users/${saber.ownerId}`)} class="text-link">{saber.ownerName}</a>
					<span class="text-muted">· {formatAge(saber.publishedAt)}</span>
				</p>
			{:else}
				<p>by AutoChart</p>
			{/if}
			{#if description}
				<p class="break-words whitespace-pre-line">{description}</p>
			{/if}
			{#if saber}
				<dl class="menu-text grid grid-cols-2 gap-3">
					<div>
						<dt class="text-lg text-muted">Downloads</dt>
						<dd class="text-3xl tabular-nums">{saber.downloadCount.toLocaleString('en')}</dd>
					</div>
					<div>
						<dt class="text-lg text-muted">Triangles</dt>
						<dd class="text-3xl tabular-nums">{saber.triangles.toLocaleString('en')}</dd>
					</div>
				</dl>
			{/if}
			<p class="text-sm text-muted">
				Choose it in the game under Sabers. Mappers can recommend it for their level in the editor,
				under Elements.
			</p>
			{#if saber}
				<div><Button href="/sabers/{saber.id}/report" variant="ghost">Report</Button></div>
			{/if}
		</section>
		{#if saber && data.isOwner && saber.moderation !== 'removed'}
			<SaberOwnerPanel {saber} />
		{/if}
		{#if saber && data.isAdmin}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={saber.moderation} action="?/moderate" kind="saber" />
			</section>
		{/if}
	</aside>
</div>
