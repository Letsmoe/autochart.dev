<!-- @component The favourite level and saber of a profile. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import SaberPicture from '#lib/components/sabers/SaberPicture.svelte';
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import LevelRow from './LevelRow.svelte';

	interface Props {
		level: LevelCard | undefined;
		saber: (SaberChoice & { title: string }) | undefined;
		/** The colours of the saber's two blades. */
		colors: { left: string; right: string };
	}

	let { level, saber, colors }: Props = $props();
</script>

<section class="panel flex flex-col gap-2 px-4! py-2!" aria-label="Favourites">
	{#if level}
		<div>
			<h2 class="mb-1 text-2xl">Favourite level</h2>
			<LevelRow {level} />
		</div>
	{/if}
	{#if saber}
		<a
			href={resolve(`sabers/${saber.id}`)}
			class="flex items-center gap-3 rounded-md no-underline hover:bg-hand-right/15"
		>
			<span class="w-24 shrink-0 overflow-hidden rounded-md">
				<SaberPicture {saber} {colors} />
			</span>
			<span class="menu-text min-w-0 pr-2">
				<h2 class="text-lg">Saber</h2>
				<span class="block truncate pr-1.5 text-2xl">{saber.title}</span>
			</span>
		</a>
	{/if}
</section>
