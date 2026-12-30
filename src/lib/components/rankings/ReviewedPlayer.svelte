<!-- @component How whoever made a play does otherwise, with their other plays in a window. -->
<script lang="ts">
	import { difficultyLabel, formatAge } from '#lib/components/site/formatting.ts';
	import { Button, Dialog } from '#lib/components/ui/index.ts';
	import type { VerificationPlay } from '#lib/shared/rankings/verification.ts';
	import ExcludePlayer from './ExcludePlayer.svelte';
	import { formatGroove, formatPercent } from './numbers';

	interface Props {
		play: VerificationPlay;
		excludeAction: string;
	}

	let { play, excludeAction }: Props = $props();

	let isOpen = $state(false);
	let playCount = $derived.by(() => {
		if (play.playCount === 1) return 'First play';
		return `${play.playCount} plays`;
	});
</script>

<div class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1">
	<p class="mr-auto text-sm text-muted">
		{playCount}
		{#if play.averageAccuracy !== undefined}
			· usually {formatPercent(play.averageAccuracy)}
		{/if}
	</p>
	{#if play.others.length > 0}
		<Button variant="ghost" size="small" onclick={() => (isOpen = true)}>Other plays</Button>
	{/if}
	{#if play.isPlayerExcluded}
		<span class="text-sm text-muted">Excluded</span>
	{:else}
		<ExcludePlayer playerId={play.playerId} playerName={play.playerName} action={excludeAction} />
	{/if}
</div>
{#if isOpen}
	<Dialog bind:open={isOpen} title="Best other plays of {play.playerName}">
		<ul class="flex flex-col gap-1.5 text-sm">
			{#each play.others as other, index (index)}
				<li class="rounded-md bg-raised/50 px-3 py-2">
					<span class="flex justify-between gap-3">
						<span class="truncate font-semibold">{other.title}</span>
						<span class="tabular-nums">{formatPercent(other.accuracy)}</span>
					</span>
					<span class="text-muted">
						{difficultyLabel(other.difficulty)} · {formatGroove(other.groove)} groove ·
						{formatAge(other.receivedAt)}
					</span>
					{#if other.flags.length > 0}
						<span class="text-hand-left">· {other.flags.length} flagged</span>
					{/if}
				</li>
			{/each}
		</ul>
	</Dialog>
{/if}
