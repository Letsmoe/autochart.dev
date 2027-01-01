<!-- @component Tools for notes, bombs, walls, arcs and chains. -->
<script lang="ts">
	import ArrowUpIcon from 'phosphor-svelte/lib/ArrowUpIcon';
	import CircleIcon from 'phosphor-svelte/lib/CircleIcon';
	import { Button, showToast } from '#lib/components/ui/index.ts';
	import { visibleColor } from '#lib/preview/visibleColor.ts';
	import type { EditorState, Tool } from '../editorState.svelte';
	import type { Rewriting } from '../rewriting.svelte';
	import Kbd from './Kbd.svelte';
	import PatternPanel from './PatternPanel.svelte';
	import PlacementGridPanel from './PlacementGridPanel.svelte';

	interface Props {
		editor: EditorState;
		/** Offers to finish the level, and patterns; lessons leave it out. */
		rewriting?: Rewriting;
		/** The tools on offer; all of them unless narrowed. */
		toolIds?: Tool[];
		hasDirections?: boolean;
		/** What the mouse does; lessons say it themselves. */
		hasHelp?: boolean;
	}

	let {
		editor,
		rewriting,
		toolIds = ['left', 'right', 'bomb', 'wall'],
		hasDirections = true,
		hasHelp = true
	}: Props = $props();

	let tools = $derived.by((): { id: Tool; label: string; color: string; action: string }[] => {
		const { saberLeft, saberRight, obstacle } = editor.content.colors;
		return [
			{ id: 'left', label: 'Left', color: saberLeft, action: 'toolLeft' },
			{ id: 'right', label: 'Right', color: saberRight, action: 'toolRight' },
			{ id: 'bomb', label: 'Bomb', color: '#8b91ab', action: 'toolBomb' },
			{ id: 'wall', label: 'Wall', color: visibleColor(obstacle), action: 'toolWall' }
		];
	});
	/** As they lie on the pad; `turn` in degrees from up. */
	const directions = [
		{ value: 4, turn: -45, name: 'up left', action: 'directionUpLeft' },
		{ value: 0, turn: 0, name: 'up', action: 'directionUp' },
		{ value: 5, turn: 45, name: 'up right', action: 'directionUpRight' },
		{ value: 2, turn: -90, name: 'left', action: 'directionLeft' },
		{ value: 8, turn: undefined, name: 'any direction', action: 'directionAny' },
		{ value: 3, turn: 90, name: 'right', action: 'directionRight' },
		{ value: 6, turn: -135, name: 'down left', action: 'directionDownLeft' },
		{ value: 1, turn: 180, name: 'down', action: 'directionDown' },
		{ value: 7, turn: 135, name: 'down right', action: 'directionDownRight' }
	];

	let directionColor = $derived.by(() => {
		if (editor.tool === 'left') return editor.content.colors.saberLeft;
		return editor.content.colors.saberRight;
	});

	function chooseDirection(direction: number): void {
		const message = editor.chooseDirection(direction);
		if (message) {
			showToast(message);
		}
	}
</script>

<div class="flex flex-col gap-5">
	<section data-tour="tools">
		<h2 class="mb-2 text-sm font-semibold text-muted">Place</h2>
		<div role="group" aria-label="Tool" class="grid grid-cols-4 gap-2">
			{#each tools.filter((tool) => toolIds.includes(tool.id)) as tool (tool.id)}
				<button
					type="button"
					class="tool glow press"
					style:--tool-color={tool.color}
					aria-pressed={editor.tool === tool.id}
					onclick={() => (editor.tool = tool.id)}
				>
					<svg viewBox="-50 -50 100 100" class="size-9" aria-hidden="true">
						{#if tool.id === 'bomb'}
							<path
								d="M0 -46L10 -28L33 -33L28 -10L46 0L28 10L33 33L10 28L0 46L-10 28L-33 33L-28 10L-46 0L-28 -10L-33 -33L-10 -28Z"
								fill={tool.color}
							/>
						{:else if tool.id === 'wall'}
							<rect
								x="-28"
								y="-42"
								width="56"
								height="84"
								rx="5"
								fill={tool.color}
								fill-opacity="0.3"
								stroke={tool.color}
								stroke-width="7"
							/>
						{:else}
							<rect x="-40" y="-40" width="80" height="80" rx="15" fill={tool.color} />
							<path d="M-25 -26H25L0 -6Z" fill="white" />
						{/if}
					</svg>
					{tool.label}
					<Kbd action={tool.action} class="absolute top-1 right-1" />
				</button>
			{/each}
		</div>
	</section>
	<section class="flex items-center gap-4" data-tour="direction">
		{#if hasDirections}
			<div
				role="group"
				aria-label="Cut direction"
				class="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-night/50 p-1.5"
				style:--tool-color={directionColor}
			>
				{#each directions as direction (direction.value)}
					<button
						type="button"
						class="direction glow press"
						aria-label="Direction {direction.name}"
						title="Cut {direction.name}"
						aria-pressed={editor.direction === direction.value}
						onclick={() => chooseDirection(direction.value)}
					>
						{#if direction.turn === undefined}
							<CircleIcon weight="fill" class="size-3" aria-hidden="true" />
						{:else}
							<ArrowUpIcon
								weight="bold"
								class="size-5"
								style="rotate: {direction.turn}deg"
								aria-hidden="true"
							/>
						{/if}
						<Kbd action={direction.action} plain class="absolute right-1 bottom-1" />
					</button>
				{/each}
			</div>
		{/if}
		{#if hasHelp}
			<ul class="flex flex-col gap-1.5 text-sm text-muted">
				<li><strong class="text-ink">Click</strong> a cell to place</li>
				<li><strong class="text-ink">Drag</strong> to aim the cut, or to move a note</li>
				<li><strong class="text-ink">Alt-drag</strong> a note to turn it</li>
				<li><strong class="text-ink">Ctrl</strong> while dragging for any angle</li>
				<li><strong class="text-ink">Middle-click</strong> to swap the colour</li>
				<li><strong class="text-ink">Right-click</strong> a note to delete it</li>
			</ul>
		{/if}
	</section>
	{#if rewriting}
		<section class="flex flex-col gap-2 border-t border-line pt-4" data-tour="finish">
			<Button
				size="small"
				disabled={rewriting.running}
				onclick={() => void rewriting.continueNotes()}
			>
				Finish in my style <Kbd action="continue" plain />
			</Button>
			<p class="text-sm text-muted">
				Writes the rest of the song after your last note, or after what you selected.
			</p>
		</section>
		<div>
			<PatternPanel {editor} />
			<PlacementGridPanel {editor} />
		</div>
	{/if}
</div>

<style>
	/* Each button shines in the colour of what it places */
	.tool,
	.direction {
		--glow-color: var(--tool-color);
	}

	.tool {
		display: flex;
		cursor: pointer;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		border: 1px solid var(--color-line);
		border-radius: 0.7rem;
		background-color: rgb(255 255 255 / 0.03);
		padding: 0.65rem 0 0.45rem;
		color: var(--color-muted);
		font-size: 0.8rem;
		font-weight: 600;
	}

	.tool:hover {
		background-color: rgb(255 255 255 / 0.08);
	}

	.tool[aria-pressed='true'] {
		border-color: var(--tool-color);
		background-color: color-mix(in srgb, var(--tool-color) 18%, transparent);
		box-shadow: 0 0 18px -4px var(--tool-color);
		color: var(--color-ink);
	}

	.direction {
		display: grid;
		width: 2.4rem;
		height: 2.4rem;
		cursor: pointer;
		place-items: center;
		border-radius: 0.5rem;
		color: var(--color-muted);
	}

	.direction:hover {
		background-color: rgb(255 255 255 / 0.1);
		color: var(--color-ink);
	}

	.direction[aria-pressed='true'] {
		background-color: var(--tool-color);
		color: white;
	}
</style>
