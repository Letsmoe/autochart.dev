<!-- @component Whose play a play nearly copies, and the switch for showing both at once. -->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';
	import type { SimilarPlay } from '#lib/shared/rankings/verification.ts';

	interface Props {
		similar: SimilarPlay;
		isShown: boolean;
	}

	let { similar, isShown = $bindable() }: Props = $props();

	let manner = $derived.by(() => {
		if (similar.alignment.isMirrored) return 'Moves like a mirrored';
		return 'Moves like';
	});
</script>

<div
	class="flex shrink-0 items-center gap-3 rounded-md border-l-4 border-hand-left bg-hand-left/10 py-1.5 pr-1.5 pl-3 text-sm"
>
	<p class="mr-auto min-w-0">
		<span class="block truncate">{manner} <strong>{similar.playerName}</strong></span>
		{#if similar.hasRecording && isShown}
			<span class="text-muted">White sabers are theirs</span>
		{/if}
	</p>
	{#if similar.hasRecording}
		<Button
			variant="secondary"
			size="small"
			aria-pressed={isShown}
			onclick={() => (isShown = !isShown)}
		>
			Show both
		</Button>
	{/if}
</div>
