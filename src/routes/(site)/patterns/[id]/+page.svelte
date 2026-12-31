<!-- @component A shared pattern's page: its preview, who made it, and what can be done with it. -->
<script lang="ts">
	import MakerCard from '#lib/components/site/MakerCard.svelte';
	import ModerationButtons from '#lib/components/site/ModerationButtons.svelte';
	import Notice from '#lib/components/site/Notice.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import PatternPlayer from '#lib/patterns/PatternPlayer.svelte';
	import { PatternStore } from '#lib/patterns/patternStore.svelte.ts';
	import { objectCount } from '#lib/shared/patterns.ts';
	import UsedInLevels from '#lib/components/workshop/UsedInLevels.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let pattern = $derived(data.pattern);
	let store: PatternStore | undefined;

	async function add(): Promise<void> {
		store ||= new PatternStore();
		if (await store.adopt(pattern)) {
			showToast('Added. Find it in the editor under Patterns.', 'success');
		}
	}
</script>

<PageTitle title={pattern.name} back="/workshop?type=pattern" />

{#if data.moderation !== 'visible'}
	<div class="mb-4">
		<Notice kind="warning">A moderator set this pattern to “{data.moderation}”.</Notice>
	</div>
{/if}
{#if form && 'message' in form}
	<div class="mb-4"><Notice kind="error">{form.message}</Notice></div>
{/if}

<div
	class="room fills grid items-start gap-6 [--eye-height:45%] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] fit:pb-6"
>
	<div class="panel min-w-0 p-3!">
		{#key pattern.id}
			<PatternPlayer content={pattern.content} />
		{/key}
	</div>

	<aside class="lean-right scroll-box flex min-w-0 flex-col gap-4 [--lean:8deg]">
		<section class="panel" aria-label="Who made it">
			<MakerCard maker={data.maker} viewerId={data.user?.id} />
		</section>
		<section class="panel flex flex-col gap-3" aria-label="About this pattern">
			<p class="text-muted">{objectCount(pattern.content)} objects</p>
			{#if pattern.tags.length > 0}
				<ul class="flex flex-wrap gap-1.5" aria-label="Tags">
					{#each pattern.tags as tag (tag)}
						<li class="rounded-full bg-raised px-3 py-0.5 text-sm">{tag}</li>
					{/each}
				</ul>
			{/if}
			<Button href="/editor?pattern={pattern.id}" data-sveltekit-reload>Use in the editor</Button>
			{#if !data.isOwner}
				<Button variant="secondary" onclick={add}>Add to my patterns</Button>
				<div><Button href="/patterns/{pattern.id}/report" variant="ghost">Report</Button></div>
			{/if}
		</section>
		<UsedInLevels kind="pattern" usage={data.usage} />
		{#if data.mayModerate}
			<section class="panel" aria-labelledby="moderate-heading">
				<h2 id="moderate-heading" class="mb-3 text-lg">Moderate</h2>
				<ModerationButtons state={data.moderation} action="?/moderate" kind="pattern" />
			</section>
		{/if}
	</aside>
</div>
