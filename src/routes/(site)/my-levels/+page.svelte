<!-- @component The signed-in account's own levels, unfinished and uploaded, beside the ways to add one. -->
<script lang="ts">
	import DownloadSimpleIcon from 'phosphor-svelte/lib/DownloadSimpleIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import ThumbsDownIcon from 'phosphor-svelte/lib/ThumbsDownIcon';
	import ThumbsUpIcon from 'phosphor-svelte/lib/ThumbsUpIcon';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import VirtualRealityIcon from 'phosphor-svelte/lib/VirtualRealityIcon';
	import { resolve } from '$app/paths';
	import LevelRow from '#lib/components/site/LevelRow.svelte';
	import PageTitle from '#lib/components/site/PageTitle.svelte';
	import LevelsInProgress from '#lib/editor/components/LevelsInProgress.svelte';
	import MenuTile from '#lib/menu/MenuTile.svelte';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const visibilityNames = { draft: 'Draft', unlisted: 'Unlisted', public: 'Public' } as const;

	function countsOf(level: LevelCard) {
		return [
			{ label: 'downloads', value: level.downloadCount, Icon: DownloadSimpleIcon },
			{ label: 'thumbs up', value: level.upCount, Icon: ThumbsUpIcon },
			{ label: 'thumbs down', value: level.downCount, Icon: ThumbsDownIcon }
		];
	}
</script>

<PageTitle title="My levels" />
<!-- Leaning panels reach further down than they are laid out, hence the room below -->
<div
	class="room fills grid grid-cols-1 items-start gap-5 [--eye-height:35%] [--lean:11deg] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.8fr)_minmax(0,1.25fr)] fit:pb-6"
>
	<div class="lean-left flex min-w-0 flex-col max-lg:order-2">
		<LevelsInProgress title="In progress" class="scroll-box">
			{#snippet empty()}
				<p class="text-muted">
					Nothing unfinished. What you make in the editor waits here, on every device.
				</p>
			{/snippet}
		</LevelsInProgress>
	</div>

	<nav
		aria-label="Add a level"
		class="grid grid-cols-3 gap-3 lg:grid-cols-1 fit:*:h-[clamp(6rem,33vh-6rem,11rem)]!"
	>
		<MenuTile
			icon={PlusIcon}
			href={resolve('editor')}
			label="Create"
			color="red"
			data-sveltekit-reload
		/>
		<MenuTile icon={UploadSimpleIcon} href={resolve('publish')} label="Upload" color="blue" />
		<MenuTile icon={VirtualRealityIcon} href={resolve('headset')} label="Headset" color="red" />
	</nav>

	<div class="lean-right flex min-w-0 flex-col max-lg:order-3">{@render uploaded()}</div>
</div>

{#snippet uploaded()}
	<section class="panel scroll-box" aria-labelledby="uploaded-heading">
		<h2 id="uploaded-heading" class="mb-3 text-2xl">On the site</h2>
		{#if data.levels.length === 0}
			<p class="text-muted">Nothing uploaded yet.</p>
		{:else}
			<ul class="flex flex-col gap-2">
				{#each data.levels as level (level.id)}
					<li>
						<LevelRow {level} />
						{@render state(level)}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/snippet}

{#snippet state(level: LevelCard)}
	<div class="flex flex-wrap items-center gap-x-4 gap-y-1 pb-2 pl-17 text-sm">
		{#if level.moderation !== 'visible'}
			<span class="rounded-full bg-hand-left-strong px-2 text-xs font-semibold">
				{level.moderation} by a moderator
			</span>
		{/if}
		{#if level.takenDown}
			<span class="rounded-full bg-hand-left-strong px-2 text-xs font-semibold">
				taken down by a copyright notice
			</span>
			<a
				href="{resolve('editor')}?level={level.id}"
				class="text-link"
				title="Opens without the song; you add your own copy"
				data-sveltekit-reload
			>
				Edit the charts
			</a>
		{/if}
		<span class="w-20 rounded-full border border-line text-center text-xs font-semibold">
			{visibilityNames[level.visibility]}
		</span>
		{#each countsOf(level) as { label, value, Icon } (label)}
			<span class="flex min-w-10 items-center gap-1.5 tabular-nums" title={label}>
				<Icon weight="bold" class="size-4 text-muted" aria-hidden="true" />
				{value}<span class="sr-only">{label}</span>
			</span>
		{/each}
	</div>
{/snippet}
