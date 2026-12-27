<!-- @component Pictures of everything that can be added to the light show at the cursor. -->
<script lang="ts">
	import { readyChoreographies } from '#lib/elements/choreographies.ts';
	import { kindName } from '#lib/elements/kinds.ts';
	import { pieceKinds, shapeKinds, type BuiltInKind } from '#lib/elements/model.ts';
	import type { ElementEditing } from '../elements.svelte';
	import { tellProblem } from '../tellProblem';
	import ElementIcon from './ElementIcon.svelte';

	interface Props {
		elements: ElementEditing;
		/** After something was added. */
		onadded: () => void;
	}

	let { elements, onadded }: Props = $props();

	function add(kind: BuiltInKind): void {
		tellProblem(elements.add(kind));
		onadded();
	}

	function addReady(ready: (typeof readyChoreographies)[number]): void {
		tellProblem(elements.addReady(ready));
		onadded();
	}
</script>

{#snippet pictures(label: string, kinds: readonly BuiltInKind[])}
	<section aria-label={label}>
		<h3 class="mb-1.5 text-sm font-semibold">{label}</h3>
		<div class="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5">
			{#each kinds as kind (kind)}
				<button
					type="button"
					class="glow press flex cursor-pointer flex-col items-center rounded-lg border border-line bg-night/60 p-1 text-[0.7rem] leading-tight text-muted hover:text-ink"
					onclick={() => add(kind)}
				>
					<ElementIcon {kind} />
					{kindName(kind)}
				</button>
			{/each}
		</div>
	</section>
{/snippet}

{@render pictures('Pieces to build with', pieceKinds)}
{@render pictures('Ready shapes', shapeKinds)}
<section aria-label="Ready choreographies">
	<h3 class="mb-1.5 text-sm font-semibold">Ready choreographies, from the cursor on</h3>
	<div class="grid grid-cols-2 gap-1.5">
		{#each readyChoreographies as ready (ready.id)}
			<button
				type="button"
				class="glow press cursor-pointer rounded-lg border border-line bg-night/60 px-2.5 py-1.5 text-left text-sm font-semibold"
				aria-label={ready.name}
				onclick={() => addReady(ready)}
			>
				{ready.name}
				<span class="block text-xs font-normal text-muted">
					{ready.description}, {ready.beats} beats
				</span>
			</button>
		{/each}
	</div>
</section>
