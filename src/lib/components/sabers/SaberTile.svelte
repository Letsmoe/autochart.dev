<!-- @component A saber in a list: its picture and its name. A link to its page, or a button with `onchoose`. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SaberChoice } from '#lib/elements/levelData.ts';
	import type { SaberColors } from '#lib/preview/saberStudio.ts';
	import { colorPairs } from './saberColors.svelte.ts';
	import SaberPicture from './SaberPicture.svelte';

	interface Props {
		saber: SaberChoice;
		title: string;
		/** A second line, such as who made it. */
		note: string;
		chosen?: boolean;
		colors?: SaberColors;
		/** Of the link. */
		onclick?: (event: MouseEvent) => void;
		onchoose?: () => void;
	}

	let {
		saber,
		title,
		note,
		chosen = false,
		colors = colorPairs[0],
		onclick,
		onchoose
	}: Props = $props();

	let classes = $derived([
		'flex w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg text-left no-underline',
		chosen ? 'lit' : 'hover:bg-hand-right/15'
	]);
</script>

{#snippet content()}
	<SaberPicture {saber} {colors} />
	<span class="menu-text w-full min-w-0 px-2.5 pt-2 pb-1">
		<span class="block truncate text-xl">{title}</span>
		<span class="block truncate text-base text-muted">{note}</span>
	</span>
{/snippet}

{#if onchoose}
	<button type="button" class={classes} aria-pressed={chosen} onclick={onchoose}>
		{@render content()}
	</button>
{:else}
	<a
		href={resolve(`sabers/${saber.id}`)}
		class={classes}
		aria-current={chosen || undefined}
		{onclick}
	>
		{@render content()}
	</a>
{/if}
