<!-- @component Something from the workshop in a list: its picture, its name and who made it, as a link to its page. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { colorPairs } from '#lib/components/sabers/saberColors.svelte.ts';
	import SaberPicture from '#lib/components/sabers/SaberPicture.svelte';
	import ShapePicture from '#lib/components/sabers/ShapePicture.svelte';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import PatternPreview from '#lib/patterns/PatternPreview.svelte';
	import type { Maker } from '#lib/shared/profiles.ts';
	import { workshopNames, type WorkshopItem } from '#lib/shared/workshop.ts';

	interface Props {
		item: WorkshopItem;
		maker: Maker | undefined;
		/** Whether to say what it is, in a list of several kinds. */
		namesKind: boolean;
		chosen?: boolean;
		onclick?: (event: MouseEvent) => void;
	}

	let { item, maker, namesKind, chosen = false, onclick }: Props = $props();
</script>

<a
	href={resolve(`${item.kind}s/${item.id}`)}
	class={[
		'flex w-full min-w-0 flex-col overflow-hidden rounded-lg text-left no-underline',
		// Small screens have no preview beside the list
		chosen ? 'lit max-lg:bg-none' : 'hover:bg-hand-right/15'
	]}
	aria-current={chosen || undefined}
	{onclick}
>
	<span class="relative block">
		{#if item.kind === 'saber'}
			<SaberPicture saber={item} colors={colorPairs[0]} />
		{:else if item.kind === 'shape'}
			<ShapePicture id={item.id} />
		{:else if item.kind === 'stage'}
			<img
				src={item.pictureAddress}
				alt=""
				width="640"
				height="360"
				loading="lazy"
				decoding="async"
				class="aspect-[18/11] w-full bg-night object-cover"
			/>
		{:else}
			<span class="flex aspect-[18/11] w-full items-center bg-night px-2">
				<PatternPreview content={item.content} />
			</span>
		{/if}
		{#if namesKind}
			<span
				class="menu-text absolute top-1.5 left-1.5 rounded-md bg-night/80 px-2 pt-1 pb-0.5 text-base"
			>
				{workshopNames[item.kind].one}
			</span>
		{/if}
	</span>
	<span class="menu-text w-full min-w-0 px-2.5 pt-2 pb-1">
		<span class="block truncate text-xl">{item.title}</span>
		<span class={['flex items-center gap-1.5 text-base', !chosen && 'text-muted']}>
			{#if maker}
				<Avatar name={maker.name} badge={maker.badge} class="size-6 text-sm" />
			{/if}
			<span class="min-w-0 truncate pr-1">{item.note}</span>
		</span>
	</span>
</a>
