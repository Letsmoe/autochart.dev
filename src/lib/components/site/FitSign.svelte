<!-- @component Says whether a difficulty is easy, right or hard for the visitor, who alone sees it. -->
<script lang="ts">
	import { fitLabels, type Fit } from '#lib/shared/rankings/ownDifficulty.ts';

	let { fit }: { fit: Fit } = $props();

	const colors: Record<Fit, string> = {
		easy: 'border-success/60 text-success',
		right: 'border-hand-right/70 text-hand-right shadow-[0_0_14px_-3px_var(--neon-cyan)]',
		hard: 'border-hand-left/70 text-hand-left'
	};
</script>

<p class={['menu-text w-fit rounded-full border px-3 pt-1.5 pb-0.5 text-lg', colors[fit]]}>
	{fitLabels[fit]}
</p>
