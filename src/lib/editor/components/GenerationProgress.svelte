<!-- @component How far a generation has come, with a way to stop it. -->
<script lang="ts">
	import { Button, ProgressBar } from '#lib/components/ui/index.ts';
	import type { GenerationProgress } from '#lib/generation/index.ts';
	import { wholePercent } from '#lib/shared/percent.ts';

	interface Props {
		progress: GenerationProgress;
		oncancel: () => void;
		/** As the middle of a screen, with the percentage in big digits. */
		large?: boolean;
	}

	let { progress, oncancel, large = false }: Props = $props();
</script>

<div class={['flex flex-col gap-2', large && 'items-center gap-5 py-6']} role="status">
	{#if large}
		<p class="neon-text menu-text text-9xl tabular-nums" aria-hidden="true">
			{wholePercent(progress.fraction)}%
		</p>
	{/if}
	<div class="w-full">
		<ProgressBar label={progress.stage} fraction={progress.fraction} />
	</div>
	<Button
		variant="secondary"
		size="small"
		class={large ? '' : 'mt-2 self-start'}
		onclick={oncancel}
	>
		Cancel
	</Button>
</div>
