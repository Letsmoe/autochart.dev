<!-- @component A saved stage's page: the stage in 3D, who made it, and what can be done with it. -->
<script lang="ts">
	import MakerCard from '#lib/components/site/MakerCard.svelte';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import { stageInfo } from '#lib/preview/stages/catalog.ts';
	import StageView from '#lib/stages/StageView.svelte';
	import UsedInLevels from '#lib/components/workshop/UsedInLevels.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let stage = $derived(data.stage);
</script>

<PageTitle title={stage.name} back="/workshop?type=stage" />

{#if stage.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this stage to “{stage.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<div
	class="room fills grid items-start gap-6 [--eye-height:45%] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="panel min-w-0 p-3!">
		{#key stage.id}
			<StageView content={data.content} label="The stage in 3D" />
		{/key}
	</div>

	<aside class="scroll-box flex min-w-0 flex-col gap-4">
		<section class="panel" aria-label="Who made it">
			<MakerCard maker={data.maker} viewerId={data.user?.id} />
		</section>
		<section class="panel flex flex-col gap-3" aria-label="About this stage">
			<p class="text-muted">Built on {stageInfo(stage.environmentName).displayName}</p>
			<Button href="/editor?stage={stage.id}" data-sveltekit-reload>Use in the editor</Button>
			{#if !data.isOwner}
				<div><Button href="/stages/{stage.id}/report" variant="ghost">Report</Button></div>
			{/if}
		</section>
		<UsedInLevels kind="stage" usage={data.usage} />
		{#if data.mayModerate}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={stage.moderation} action="?/moderate" kind="stage" />
			</section>
		{/if}
	</aside>
</div>
