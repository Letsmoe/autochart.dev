<!--
@component The tour through the workspace: dims all but the part a step is about and explains it in a card.
The dimming takes no pointer input, so the whole editor stays usable.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { Button } from '#lib/components/ui/index.ts';
	import Kbd from '../components/Kbd.svelte';
	import type { EditorState } from '../editorState.svelte';
	import { thingsOf } from '../showEditing';
	import { cardPosition, surrounding, type Box } from './placement';
	import type { Preparation, Snapshot, TourStep, Watch } from './steps';
	import type { Tour } from './tour.svelte';

	interface Props {
		tour: Tour;
		steps: TourStep[];
		editor: EditorState;
		/** The selected tab of the side panel. */
		tab: string;
		helping: boolean;
		onprepare: (preparation: Preparation) => void;
	}

	let { tour, steps, editor, tab, helping, onprepare }: Props = $props();

	const id = $props.id();
	const spotPadding = 6;
	/** Long enough to see what one's own action did. */
	const advanceMilliseconds = 1600;

	let spots = $state.raw<Box[]>([]);
	let watch = $state.raw<Watch>();
	let done = $state(false);
	let pointerIsDown = $state(false);
	let card = $state<HTMLElement>();
	let cardWidth = $state(320);
	let cardHeight = $state(200);
	let windowWidth = $state(0);
	let windowHeight = $state(0);

	let step = $derived.by(() => {
		if (tour.index === undefined) {
			return undefined;
		}
		return steps[tour.index];
	});
	let isLast = $derived(tour.index === tour.length - 1);
	let clearSpots = $derived.by(() => {
		if (step?.isBesideFirst) {
			return spots.slice(0, 1);
		}
		return spots;
	});
	let position = $derived(
		cardPosition(
			surrounding(clearSpots),
			{ width: cardWidth, height: cardHeight },
			{ width: windowWidth, height: windowHeight }
		)
	);

	function snapshot(): Snapshot {
		const { beatmap } = editor.difficulty;
		const { notes, bombs, walls, basicEvents, colorGroups, boostEvents } = beatmap;
		const { show } = editor.elements;
		return {
			hoveredLight: editor.hoveredTrack?.name,
			brush: editor.brush,
			lightCount: basicEvents.length + colorGroups.length + boostEvents.length,
			span: editor.span,
			show,
			elementCount: show.elements.length,
			cueCount: thingsOf(show).reduce((sum, { cues = [] }) => sum + cues.length, 0),
			chosenElementCount: editor.elements.selectedIds.length,
			stageName: editor.content.environmentName,
			colors: JSON.stringify(editor.content.colors),
			snap: editor.snap,
			isLooping: editor.isLooping,
			joinedCount: beatmap.arcs.length + beatmap.chains.length,
			speedChangeCount: beatmap.jumpSpeedEvents.length,
			isRotating: editor.lane.isOffered,
			laneRotation: editor.lane.rotation,
			isExtended: editor.placementGrid !== undefined,
			hasTiedSides: editor.hasTiedSides,
			playing: editor.playback.playing,
			seconds: editor.playback.seconds,
			tool: editor.tool,
			direction: editor.direction,
			objects: [...notes, ...bombs, ...walls],
			selection: editor.selection,
			mode: editor.mode,
			tab,
			helping
		};
	}

	function elementOf(target: string): HTMLElement | null {
		return document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
	}

	/** A part of a side panel may be folded away. */
	function unfold(target: string): void {
		const part = elementOf(target)?.querySelector<HTMLDetailsElement>(':scope > details');
		if (part) part.open = true;
	}

	function spotOf(target: string): Box | undefined {
		const bounds = elementOf(target)?.getBoundingClientRect();
		if (bounds === undefined || bounds.width === 0 || bounds.height === 0) {
			return undefined;
		}
		const left = Math.max(0, bounds.left - spotPadding);
		const top = Math.max(0, bounds.top - spotPadding);
		return {
			left,
			top,
			width: Math.min(windowWidth, bounds.right + spotPadding) - left,
			height: Math.min(windowHeight, bounds.bottom + spotPadding) - top
		};
	}

	function measure(targets: string[]): void {
		const next = targets.map(spotOf).filter((spot) => spot !== undefined);
		if (JSON.stringify(next) !== JSON.stringify(spots)) {
			spots = next;
		}
	}

	/** Keys like Space belong to the editor again, so the card takes the focus, not one of its buttons. */
	function takeFocus(): void {
		const focused = document.activeElement;
		if (focused === document.body || card?.contains(focused)) {
			card?.focus({ preventScroll: true });
		}
	}

	async function enter(entered: TourStep): Promise<void> {
		if (entered.prepare) {
			onprepare(entered.prepare);
		}
		await tick();
		if (step !== entered) {
			return;
		}
		entered.targets.forEach(unfold);
		await tick();
		const element = elementOf(entered.targets[0]);
		if (element === null || element.getClientRects().length === 0) {
			tour.skipStep();
			return;
		}
		element.scrollIntoView({ block: 'nearest' });
		takeFocus();
		watch = entered.watch?.(snapshot());
	}

	$effect(() => {
		const entered = step;
		watch = undefined;
		done = false;
		if (entered !== undefined) {
			untrack(() => void enter(entered));
		}
	});

	/** The page changes under the card in many ways, so the targets are measured every frame. */
	$effect(() => {
		const targets = step?.targets;
		if (targets === undefined) {
			return;
		}
		let frame = 0;
		const follow = () => {
			measure(targets);
			frame = requestAnimationFrame(follow);
		};
		untrack(follow);
		return () => cancelAnimationFrame(frame);
	});

	$effect(() => {
		if (watch?.(snapshot())) {
			done = true;
		}
	});

	$effect(() => {
		if (!done || pointerIsDown) {
			return;
		}
		const delay = untrack(() => step?.lingerMilliseconds) || advanceMilliseconds;
		const timer = setTimeout(() => tour.next(), delay);
		return () => clearTimeout(timer);
	});

	/** Before the editor's hotkeys, which would take Escape and Tab. */
	function keydown(event: KeyboardEvent): void {
		const target = event.target;
		if (step === undefined || !(target instanceof Element) || target.closest('dialog')) {
			return;
		}
		const asksForTab = step.usesTab && target === card;
		if (event.key === 'Tab' && card?.contains(target) && !asksForTab) {
			event.stopPropagation();
			return;
		}
		// An open panel takes Escape for itself
		if (event.key !== 'Escape' || target.closest('[data-open-popover]')) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		tour.leave();
	}
</script>

<svelte:window
	bind:innerWidth={windowWidth}
	bind:innerHeight={windowHeight}
	onkeydowncapture={keydown}
	onpointerdowncapture={() => (pointerIsDown = true)}
	onpointerupcapture={() => (pointerIsDown = false)}
	onpointercancelcapture={() => (pointerIsDown = false)}
/>

{#if step}
	<svg class="pointer-events-none fixed inset-0 z-40 h-screen w-screen" aria-hidden="true">
		<mask id="{id}-mask">
			<rect width="100%" height="100%" fill="white" />
			{#each spots as spot, index (index)}
				<rect x={spot.left} y={spot.top} width={spot.width} height={spot.height} rx="10" />
			{/each}
		</mask>
		<rect width="100%" height="100%" class="fill-night/70" mask="url(#{id}-mask)" />
		{#each spots as spot, index (index)}
			<rect
				x={spot.left}
				y={spot.top}
				width={spot.width}
				height={spot.height}
				rx="10"
				fill="none"
				stroke-width="2"
				class="stroke-hand-right"
			/>
		{/each}
	</svg>
	<div
		bind:this={card}
		bind:offsetWidth={cardWidth}
		bind:offsetHeight={cardHeight}
		role="dialog"
		aria-modal="false"
		aria-labelledby="{id}-title"
		aria-describedby="{id}-text"
		tabindex="-1"
		class="panel fixed z-50 flex max-h-[calc(100vh-1rem)] w-80 max-w-[calc(100vw-1rem)] flex-col gap-3 overflow-y-auto bg-surface/95 outline-none motion-safe:transition-[left,top] motion-safe:duration-200"
		style:left="{position.left}px"
		style:top="{position.top}px"
	>
		<div class="flex items-center justify-between gap-3 text-xs text-muted">
			<span>Step {(tour.index || 0) + 1} of {tour.length}</span>
			<span class="flex grow gap-1" aria-hidden="true">
				{#each steps as { id: stepId }, index (stepId)}
					<span
						class={[
							'h-1 grow rounded-full',
							index <= (tour.index || 0) ? 'bg-hand-right' : 'bg-line'
						]}
					></span>
				{/each}
			</span>
		</div>
		<div aria-live="polite" aria-atomic="true">
			<h2 id="{id}-title" class="text-2xl">{step.title}</h2>
			<p id="{id}-text" class="mt-1 text-sm">
				{#each step.text as part, index (index)}
					{#if typeof part === 'string'}
						{part}
					{:else}
						<Kbd action={part.action} />
					{/if}
				{/each}
			</p>
			<p class="mt-1 h-5 text-sm font-semibold text-success">
				{#if done}Well done!{/if}
			</p>
		</div>
		<div class="flex items-center gap-2">
			<Button size="small" variant="ghost" class="mr-auto" onclick={() => tour.leave()}>
				{isLast ? 'Close' : 'Skip'}
			</Button>
			<Button
				size="small"
				variant="secondary"
				disabled={tour.index === 0}
				onclick={() => tour.back()}
			>
				Back
			</Button>
			<Button size="small" onclick={() => tour.next()}>{isLast ? 'Finish' : 'Next'}</Button>
		</div>
	</div>
{/if}
