<!-- @component The chosen thing from the workshop beside the list: large, in 3D where it has three dimensions. -->
<script lang="ts">
	import SaberColorFields from '#lib/components/sabers/SaberColorFields.svelte';
	import SaberViewer from '#lib/components/sabers/SaberViewer.svelte';
	import ShapeViewer from '#lib/components/sabers/ShapeViewer.svelte';
	import MakerCard from '#lib/components/site/MakerCard.svelte';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import PatternPreview from '#lib/patterns/PatternPreview.svelte';
	import { PatternStore } from '#lib/patterns/patternStore.svelte.ts';
	import { stageInfo } from '#lib/preview/stages/catalog.ts';
	import type { SharedPattern } from '#lib/shared/patterns.ts';
	import type { Maker } from '#lib/shared/profiles.ts';
	import { workshopNames, type WorkshopItem } from '#lib/shared/workshop.ts';

	interface Props {
		item: WorkshopItem;
		maker: Maker | undefined;
		userId: string | undefined;
	}

	let { item, maker, userId }: Props = $props();

	let store: PatternStore | undefined;

	let details = $derived.by(() => {
		if (item.kind === 'stage') return `Built on ${stageInfo(item.environmentName).displayName}`;
		if (item.kind === 'pattern') return [item.description, ...item.tags].join(' · ');
		return item.description;
	});

	/** The 3D view and what the stage holds are too large to load with the list. */
	async function loadStage(id: string) {
		const [view, response] = await Promise.all([
			import('#lib/stages/StageView.svelte'),
			fetch(`/api/stages/${id}`)
		]);
		if (!response.ok) throw new Error(`The stage answers with ${response.status}`);
		const { content } = (await response.json()) as { content: string };
		return { StageView: view.default, content };
	}

	async function add(): Promise<void> {
		if (item.kind !== 'pattern') return;
		const { id, title, content, tags, ownerId } = item;
		store ||= new PatternStore();
		const pattern: SharedPattern = {
			id,
			name: title,
			content,
			tags,
			ownerId: ownerId || '',
			ownerName: ''
		};
		if (await store.adopt(pattern)) {
			showToast('Added. Find it in the editor under Patterns.', 'success');
		}
	}
</script>

{#snippet stagePicture(address: string)}
	<img src={address} alt="" class="aspect-video w-full rounded-xl bg-night object-cover" />
{/snippet}

<section
	aria-label="Chosen {workshopNames[item.kind].one.toLowerCase()}"
	class="panel scroll-box flex flex-col gap-3"
>
	<div class="flex flex-wrap items-center gap-3">
		<div class="menu-text min-w-48 flex-1">
			<h2 class="truncate pr-2 text-4xl">{item.title}</h2>
			<p class="truncate text-lg text-muted">{workshopNames[item.kind].one} · {item.note}</p>
		</div>
		{#if item.kind === 'stage' || item.kind === 'pattern'}
			<Button href="/editor?{item.kind}={item.id}" data-sveltekit-reload>Use in the editor</Button>
		{/if}
		{#if item.kind === 'pattern' && item.ownerId !== userId}
			<Button variant="secondary" onclick={add}>Add to mine</Button>
		{/if}
		<Button variant="secondary" href="/{item.kind}s/{item.id}">Open</Button>
	</div>
	{#if maker}
		<MakerCard {maker} viewerId={userId} />
	{/if}
	{#if item.kind === 'saber'}
		<SaberViewer saber={item} />
		<SaberColorFields />
	{:else if item.kind === 'shape'}
		<ShapeViewer shape={item.id} />
		<SaberColorFields labels={{ left: 'First', right: 'Second' }} />
	{:else if item.kind === 'stage'}
		{#key item.id}
			{#await loadStage(item.id)}
				{@render stagePicture(item.pictureAddress)}
			{:then { StageView, content }}
				<StageView {content} label="The stage in 3D" />
			{:catch}
				{@render stagePicture(item.pictureAddress)}
			{/await}
		{/key}
	{:else}
		{#key item.id}
			{#await import('#lib/patterns/PatternPlayer.svelte')}
				<div class="aspect-video rounded-xl bg-night"></div>
			{:then { default: PatternPlayer }}
				<PatternPlayer content={item.content} />
			{:catch}
				<div class="rounded-lg bg-night p-4"><PatternPreview content={item.content} /></div>
			{/await}
		{/key}
	{/if}
	{#if details}
		<p class="line-clamp-3 text-sm break-words text-muted">{details}</p>
	{/if}
</section>
