<!-- @component A level as a row of a song list. It links to the level's page. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { LevelCard } from '#lib/shared/catalogue.ts';
	import AiLabel from './AiLabel.svelte';
	import CoverArt from './CoverArt.svelte';
	import { formatDuration } from './formatting';

	interface Props {
		level: LevelCard;
		chosen?: boolean;
		onclick?: (event: MouseEvent) => void;
	}

	let { level, chosen = false, onclick }: Props = $props();

	let densest = $derived(
		Math.max(...level.difficulties.map((difficulty) => difficulty.notesPerSecond))
	);
</script>

<a
	href={resolve(`levels/${level.id}`)}
	class={[
		'flex items-center gap-3 rounded-md pr-3 no-underline',
		chosen ? 'lit' : 'hover:bg-hand-right/15'
	]}
	aria-current={chosen || undefined}
	{onclick}
>
	<CoverArt {level} class="size-14 shrink-0 rounded-md" />
	<span class="menu-text min-w-0 flex-1">
		<span class="block truncate pt-1 pr-1.5 text-2xl">{level.title}</span>
		<span class="flex items-center gap-2 text-lg text-muted">
			<span class="truncate pr-1">{level.songAuthorName || level.ownerName}</span>
			{#if level.aiGenerated}<AiLabel />{/if}
		</span>
	</span>
	<span class="menu-text text-right text-xl tabular-nums">
		<span class="block pt-1">{formatDuration(level.durationSeconds)}</span>
		<span class="block text-base text-muted">
			{densest.toFixed(1)}<span aria-hidden="true">/s</span>
			<span class="sr-only">notes per second</span>
		</span>
	</span>
</a>
