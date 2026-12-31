<!-- @component A shape's page: the shape in 3D and in any colours, who made it, and what can be done with it. -->
<script lang="ts">
	import SaberColorFields from '#lib/components/sabers/SaberColorFields.svelte';
	import SaberOwnerPanel from '#lib/components/sabers/SaberOwnerPanel.svelte';
	import ShapeViewer from '#lib/components/sabers/ShapeViewer.svelte';
	import { formatAge } from '#lib/components/site/formatting.ts';
	import MakerCard from '#lib/components/site/MakerCard.svelte';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import UsedInLevels from '#lib/components/workshop/UsedInLevels.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let shape = $derived(data.shape);
</script>

<PageTitle title={shape.title} back="/workshop?type=shape" />

{#if shape.takenDown}
	<div class="mb-4">
		<Notice kind="warning">This shape is taken down after a copyright notice.</Notice>
	</div>
{:else if shape.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this shape to “{shape.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<div
	class="room fills grid items-start gap-6 [--eye-height:45%] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="panel flex min-w-0 flex-col gap-3 p-3!">
		<ShapeViewer shape={shape.id} class="aspect-[1.9]" />
		<SaberColorFields labels={{ left: 'First', right: 'Second' }} />
	</div>

	<aside class="lean-right scroll-box flex min-w-0 flex-col gap-4 [--lean:8deg]">
		<section class="panel" aria-label="Who made it">
			<MakerCard maker={data.maker} viewerId={data.user?.id} />
		</section>
		<section class="panel flex flex-col gap-3" aria-label="About this shape">
			<p class="text-muted">Published {formatAge(shape.publishedAt)}</p>
			{#if shape.description}
				<p class="break-words whitespace-pre-line">{shape.description}</p>
			{/if}
			<dl class="menu-text grid grid-cols-2 gap-3">
				<div>
					<dt class="text-lg text-muted">Downloads</dt>
					<dd class="text-3xl tabular-nums">{shape.downloadCount.toLocaleString('en')}</dd>
				</div>
				<div>
					<dt class="text-lg text-muted">Triangles</dt>
					<dd class="text-3xl tabular-nums">{shape.triangles.toLocaleString('en')}</dd>
				</div>
			</dl>
			<div><Button href="/shapes/{shape.id}/report" variant="ghost">Report</Button></div>
		</section>
		<UsedInLevels kind="shape" usage={data.usage} />
		{#if data.isOwner && shape.moderation !== 'removed'}
			<SaberOwnerPanel saber={shape} />
		{/if}
		{#if data.mayModerate}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={shape.moderation} action="?/moderate" kind="shape" />
			</section>
		{/if}
	</aside>
</div>
