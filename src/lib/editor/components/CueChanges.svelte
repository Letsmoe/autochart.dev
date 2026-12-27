<!-- @component What the chosen cues change about their elements, each of which can be left out. -->
<script lang="ts">
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { cueTargetNames, type CueTargets } from '#lib/elements/model.ts';
	import type { ElementEditing } from '../elements.svelte';

	let { elements }: { elements: ElementEditing } = $props();

	const targetLabels: Record<keyof CueTargets, string> = {
		position: 'Position',
		rotation: 'Turn',
		scale: 'Size',
		spacing: 'Spacing',
		twist: 'Turn from copy to copy',
		radius: 'Radius',
		degrees: 'Spread',
		brightness: 'Brightness',
		glow: 'Glow',
		color: 'Colours'
	};

	let changedNames = $derived(
		cueTargetNames.filter((name) =>
			elements.chosenElementCues.some(({ cue }) => cue[name] !== undefined)
		)
	);
</script>

{#if changedNames.length === 0}
	<p class="text-sm text-muted">
		Nothing yet. Move, turn or recolour the element while the cursor is here.
	</p>
{:else}
	<ul aria-label="What the cues change" class="flex flex-wrap gap-1">
		{#each changedNames as name (name)}
			<li
				class="flex items-center gap-1 rounded-full border border-line bg-raised/60 pr-1 pl-2.5 text-sm"
			>
				{targetLabels[name]}
				<button
					type="button"
					class="cursor-pointer p-1 text-muted hover:text-ink"
					aria-label="Leave {targetLabels[name]} as it is"
					title="Leave it as it is"
					onclick={() => elements.leaveOut(name)}
				>
					<XIcon weight="bold" class="size-3" aria-hidden="true" />
				</button>
			</li>
		{/each}
	</ul>
{/if}
