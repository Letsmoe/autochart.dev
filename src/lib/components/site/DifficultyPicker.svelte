<!-- @component Chooses one of a level's difficulties, shown side by side. -->
<script lang="ts">
	import type { DifficultySummary } from '#lib/shared/catalogue.ts';
	import { difficultyLabel } from './formatting';

	interface Props {
		difficulties: DifficultySummary[];
		index: number;
	}

	let { difficulties, index = $bindable() }: Props = $props();

	/** The characteristic only where it is not the usual one. */
	function labelOf({ characteristic, name }: DifficultySummary): string {
		if (characteristic === 'Standard') return difficultyLabel(name);
		return `${difficultyLabel(name)} · ${characteristic}`;
	}
</script>

<div role="group" aria-label="Difficulty" class="flex flex-wrap gap-1">
	{#each difficulties as difficulty, position (`${difficulty.characteristic} ${difficulty.name}`)}
		<button
			type="button"
			class="menu-text glow press max-w-56 flex-1 cursor-pointer rounded-md bg-white/7 px-3 pt-2 pb-1 text-xl whitespace-nowrap text-muted uppercase hover:bg-white/13 hover:text-ink aria-pressed:bg-hand-right-strong/50 aria-pressed:text-hand-right"
			aria-pressed={position === index}
			onclick={() => (index = position)}
		>
			{labelOf(difficulty)}
		</button>
	{/each}
</div>
