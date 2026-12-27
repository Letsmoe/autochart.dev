<!-- @component What can be done with the chosen light elements, shown right at them in the 3D view. -->
<script lang="ts">
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import ArrowsOutCardinalIcon from 'phosphor-svelte/lib/ArrowsOutCardinalIcon';
	import CopyIcon from 'phosphor-svelte/lib/CopyIcon';
	import EyeIcon from 'phosphor-svelte/lib/EyeIcon';
	import EyeSlashIcon from 'phosphor-svelte/lib/EyeSlashIcon';
	import FlipHorizontalIcon from 'phosphor-svelte/lib/FlipHorizontalIcon';
	import LinkBreakIcon from 'phosphor-svelte/lib/LinkBreakIcon';
	import MapPinIcon from 'phosphor-svelte/lib/MapPinIcon';
	import PaletteIcon from 'phosphor-svelte/lib/PaletteIcon';
	import ResizeIcon from 'phosphor-svelte/lib/ResizeIcon';
	import SpiralIcon from 'phosphor-svelte/lib/SpiralIcon';
	import StackIcon from 'phosphor-svelte/lib/StackIcon';
	import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
	import UniteIcon from 'phosphor-svelte/lib/UniteIcon';
	import { isGroup } from '#lib/elements/model.ts';
	import type { ScreenBox } from '#lib/preview/chosenBox.ts';
	import type { EditorState } from '../editorState.svelte';
	import { tellProblem } from '../tellProblem';
	import BarButton from './bar/BarButton.svelte';
	import BarDivider from './bar/BarDivider.svelte';
	import BarPopover from './bar/BarPopover.svelte';
	import FloatingBar from './bar/FloatingBar.svelte';
	import DragReadout from './DragReadout.svelte';
	import ElementCopies from './ElementCopies.svelte';
	import ElementLight from './ElementLight.svelte';
	import ElementMotion from './ElementMotion.svelte';
	import ElementPlace from './ElementPlace.svelte';
	import SeparateCopies from './SeparateCopies.svelte';

	interface Props {
		editor: EditorState;
		/** Where the chosen elements are in the view, unless they are out of sight. */
		box?: ScreenBox;
		/** The view's. */
		width: number;
		height: number;
	}

	let { editor, box, width, height }: Props = $props();

	const handles = [
		{
			id: 'translate',
			label: 'Move',
			hint: 'Pull the arrows to move it. Shift: slowly, Ctrl: in steps',
			action: 'elementMove',
			icon: ArrowsOutCardinalIcon
		},
		{
			id: 'rotate',
			label: 'Turn',
			hint: 'Pull the rings to turn it. Shift: slowly, Ctrl: in steps',
			action: 'elementTurn',
			icon: ArrowsClockwiseIcon
		},
		{
			id: 'scale',
			label: 'Scale',
			hint: 'Pull the ends to make it larger or smaller. Shift: slowly, Ctrl: in steps',
			action: 'elementScale',
			icon: ResizeIcon
		}
	] as const;
	/** Pixels that the handles reach up from the middle, which the bar must not cover. */
	const handleReach = 110;
	/** They also reach to the sides. */
	const handleWidth = 70;
	/** Leaves the buttons at the top of the view free. */
	const highest = 124;
	const warningHeight = 28;
	const bottomGap = 16;

	let { elements } = $derived(editor);
	let { main, mainElement, shown } = $derived(elements);
	let hasGroups = $derived(elements.selected.some(isGroup));
	let isSingleElement = $derived(
		mainElement !== undefined &&
			mainElement.kind !== 'stageObject' &&
			elements.selected.length === 1
	);
	let isHiding = $derived(elements.selectedIds.some((id) => elements.hidingIds.includes(id)));
	/** Near the lower edge while there is nothing to point at. */
	let anchor = $derived.by(() => {
		const lowest = height - bottomGap;
		if (box === undefined) {
			return { x: width / 2, y: lowest };
		}
		const middle = box.top + box.height / 2;
		const above = Math.min(box.top, middle - handleReach);
		const top = highest + Number(isHiding) * warningHeight;
		return { x: box.left + box.width / 2, y: Math.min(lowest, Math.max(top, above)) };
	});

	/** The view begins at the left of the window. */
	function chosenSpan() {
		if (box === undefined) {
			return undefined;
		}
		const reach = Math.max(handleWidth, box.width / 2);
		return { left: anchor.x - reach, right: anchor.x + reach };
	}
</script>

<FloatingBar
	label="Actions for the elements"
	tourTarget="element-bar"
	x={anchor.x}
	y={anchor.y}
	{width}
>
	{#if isHiding}
		<!-- Without a width of its own, so that the buttons decide how wide the bar is -->
		<p role="status" class="w-0 min-w-full px-2 pt-1 text-sm text-warning">
			This element is where notes fly. Move it aside, or players cannot see them.
		</p>
	{/if}
	{#each handles as { id, label, hint, action, icon } (id)}
		<BarButton
			{label}
			caption={label}
			title={hint}
			{action}
			{icon}
			aria-pressed={elements.handles === id}
			onclick={() => (elements.handles = id)}
		/>
	{/each}
	<BarDivider />
	<BarButton
		label="Set a cue"
		action="elementCue"
		tone="cyan"
		title="It arrives here as it stands now. What you change at this beat belongs to the cue."
		onclick={() => tellProblem(elements.setCue())}
	/>
	<BarButton
		label="Appears here"
		caption="Appear"
		title="Lights it up from the cursor on"
		icon={EyeIcon}
		onclick={() => tellProblem(elements.setLit(true))}
	/>
	<BarButton
		label="Disappears here"
		caption="Vanish"
		title="Puts it out from the cursor on"
		icon={EyeSlashIcon}
		onclick={() => tellProblem(elements.setLit(false))}
	/>
	<BarDivider />
	{#if main && shown}
		<BarPopover label="Place and size" caption="Place" icon={MapPinIcon} beside={chosenSpan}>
			<ElementPlace {elements} {shown} />
		</BarPopover>
		<BarPopover label="Colours and light" caption="Colours" icon={PaletteIcon} beside={chosenSpan}>
			<ElementLight {editor} {shown} />
		</BarPopover>
		<BarPopover label="Copies" caption="Copies" icon={StackIcon} beside={chosenSpan}>
			{#if isSingleElement && mainElement}
				<ElementCopies {elements} element={mainElement} {shown} />
			{:else}
				<SeparateCopies {elements} />
			{/if}
		</BarPopover>
		<BarPopover label="Motion" caption="Motion" icon={SpiralIcon} beside={chosenSpan}>
			<ElementMotion {elements} thing={main} />
		</BarPopover>
		<BarDivider />
	{/if}
	{#if elements.selected.length > 1}
		<BarButton
			label="Group"
			caption="Group"
			title="Makes them one thing that moves, lights up and gets cues together"
			icon={UniteIcon}
			action="elementGroup"
			onclick={() => tellProblem(elements.group())}
		/>
	{/if}
	{#if hasGroups}
		<BarButton
			label="Take the group apart"
			caption="Ungroup"
			icon={LinkBreakIcon}
			action="elementUngroup"
			onclick={() => elements.ungroup()}
		/>
	{/if}
	<BarButton
		label="Duplicate"
		caption="Duplicate"
		icon={CopyIcon}
		action="elementDuplicate"
		onclick={() => tellProblem(elements.duplicate())}
	/>
	<BarButton
		label="Mirror"
		caption="Mirror"
		title="Moves it to the other side of the lane"
		icon={FlipHorizontalIcon}
		action="mirror"
		onclick={() => elements.mirror()}
	/>
	<BarButton
		label="Delete"
		caption="Delete"
		icon={TrashIcon}
		action="delete"
		onclick={() => elements.remove()}
	/>
	{#if elements.isDragging && shown}
		<DragReadout handles={elements.handles} {shown} />
	{/if}
</FloatingBar>
