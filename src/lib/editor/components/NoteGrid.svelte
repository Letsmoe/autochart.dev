<!-- @component The grid at the cursor, laid over the 3D view: place, turn, move, swap and remove notes and bombs. -->
<script lang="ts">
	import { showToast } from '#lib/components/ui/index.ts';
	import type { Bomb, Note, Wall } from '#lib/level/index.ts';
	import type { CellBox } from '#lib/preview/gridProjection.ts';
	import type { Cell } from '#lib/preview/noteMotion.ts';
	import { aimOfDrag } from '../dragDirection';
	import type { EditorState } from '../editorState.svelte';
	import type { Aim } from '../flow';
	import { ghostOf, type Ghost } from '../ghost';
	import { isInside } from '../hints/places';
	import { ObjectWheel } from '../objectWheel';
	import { move } from '../operations';
	import { objectsAt, toleranceOf, usualGrid, wallBetween } from '../placementGrid';
	import { middleButton } from '../timelinePointer';
	import NoteGhost from './NoteGhost.svelte';

	interface Props {
		editor: EditorState;
		cells: CellBox[];
	}

	interface Press extends Cell {
		object?: Note | Bomb;
		/** With a key held that adds to the selection or takes out of it. */
		isAdding: boolean;
		startX: number;
		startY: number;
	}

	let { editor, cells }: Props = $props();

	let pressed = $state.raw<Press>();
	let hovered = $state.raw<Cell>();
	/** Of the note being drawn or turned, while the pointer is down. */
	let drawn = $state.raw<Aim>();
	const objectWheel = new ObjectWheel();

	let beat = $derived(editor.cursorBeat);
	let tolerance = $derived(toleranceOf(editor.snap));
	let here = $derived(
		objectsAt(editor.difficulty.beatmap, beat, editor.snap).filter((object) =>
			editor.lane.isSeen(object.beat)
		)
	);
	let walls = $derived(
		editor.difficulty.beatmap.walls.filter(
			(wall) =>
				wall.beat <= beat + tolerance &&
				wall.beat + wall.duration >= beat &&
				editor.lane.isSeen(wall.beat)
		)
	);
	/** Where a press would place something. */
	let target = $derived.by(() => {
		if (pressed === undefined) {
			return hovered;
		}
		if (pressed.object !== undefined) {
			return undefined;
		}
		return pressed;
	});

	let isMoving = $derived(pressed?.object !== undefined && drawn === undefined);

	/** What the chosen tool would place. */
	let placing = $derived.by((): Ghost | undefined => {
		if (editor.tool === 'wall') {
			return undefined;
		}
		if (editor.tool === 'bomb') {
			return 'bomb';
		}
		const color = ['left', 'right'].indexOf(editor.tool);
		return { color, direction: editor.direction, angleOffset: 0, ...drawn };
	});
	/** Where the dragged objects would land. */
	let landing = $derived.by((): (Note | Bomb)[] => {
		if (pressed?.object === undefined || hovered === undefined || drawn !== undefined) {
			return [];
		}
		const [columns, rows] = [hovered.x - pressed.x, hovered.y - pressed.y];
		if (columns === 0 && rows === 0) {
			return [];
		}
		const dragged = new Set(here.filter((object) => editor.selection.has(object)));
		const { beatmap } = move(
			editor.difficulty.beatmap,
			dragged,
			0,
			columns,
			rows,
			editor.isExtended
		);
		const before = new Set<Note | Bomb>(here);
		return [...beatmap.notes, ...beatmap.bombs].filter(
			(object) => Math.abs(object.beat - beat) < tolerance && !before.has(object)
		);
	});

	function ghostIn(x: number, y: number): Ghost | undefined {
		const landed = landing.find((object) => object.x === x && object.y === y);
		if (landed !== undefined) {
			return ghostOf(landed);
		}
		const turning = pressed?.object;
		if (drawn !== undefined && turning !== undefined && 'color' in turning) {
			if (turning.x === x && turning.y === y) {
				return { ...turning, ...drawn };
			}
			return undefined;
		}
		if (isTarget(x, y) && objectIn(x, y) === undefined) {
			return placing;
		}
		return undefined;
	}

	function objectIn(x: number, y: number): Note | Bomb | undefined {
		return here.find((item) => item.x === x && item.y === y);
	}

	function wallIn(x: number, y: number): Wall | undefined {
		return walls.find((wall) => isInside({ x, y }, wall));
	}

	function nameOf(object: Note | Bomb | undefined): string {
		if (object === undefined) {
			return 'empty';
		}
		if (!('color' in object)) {
			return 'bomb';
		}
		return `${['red', 'blue'][object.color]} note`;
	}

	function isTarget(x: number, y: number): boolean {
		return target?.x === x && target.y === y;
	}

	function cursorOver(object: Note | Bomb | undefined): string {
		if (isMoving) {
			return 'cursor-grabbing';
		}
		if (object !== undefined && pressed === undefined) {
			return 'cursor-grab';
		}
		return 'cursor-crosshair';
	}

	function removeAt(x: number, y: number): void {
		const object = objectIn(x, y) || wallIn(x, y);
		if (object === undefined) {
			return;
		}
		editor.selection = new Set([object]);
		editor.deleteSelection();
	}

	function press(event: PointerEvent, x: number, y: number): void {
		if (event.button === 2) {
			removeAt(x, y);
			return;
		}
		const object = objectIn(x, y);
		if (event.button === middleButton && object !== undefined) {
			editor.swapColorOf(object);
		}
		if (event.button !== 0) {
			return;
		}
		const isAdding = event.ctrlKey || event.metaKey || event.shiftKey;
		if (object !== undefined) {
			editor.select(object, isAdding);
		}
		pressed = { x, y, object, isAdding, startX: event.clientX, startY: event.clientY };
	}

	/** Dragging from an empty cell aims a new note. One that is there moves, or turns with Alt. */
	function drawsAim({ object }: Press, isTurning: boolean): boolean {
		if (object === undefined) {
			return editor.tool === 'left' || editor.tool === 'right';
		}
		return isTurning && 'color' in object;
	}

	function drag(event: PointerEvent): void {
		if (pressed === undefined || !drawsAim(pressed, event.altKey)) {
			drawn = undefined;
			return;
		}
		const isFine = event.ctrlKey || event.metaKey;
		drawn = aimOfDrag(event.clientX - pressed.startX, event.clientY - pressed.startY, isFine);
	}

	/** The cell under the pointer, wherever the press began. */
	function cellAt(event: PointerEvent): Cell | undefined {
		const element = document.elementFromPoint(event.clientX, event.clientY);
		const name = element?.closest('[data-cell]')?.getAttribute('data-cell');
		return cells.find(({ x, y }) => `${x}/${y}` === name);
	}

	function release(event: PointerEvent): void {
		if (pressed === undefined) {
			return;
		}
		const start = pressed;
		const end = cellAt(event) || start;
		const aim = drawn;
		pressed = undefined;
		drawn = undefined;
		if (start.object !== undefined && aim !== undefined) {
			turnTo(aim);
			return;
		}
		if (start.object !== undefined) {
			drop(start.object, start, end);
			return;
		}
		if (editor.tool === 'wall') {
			placeWall(start, end);
			return;
		}
		if (aim !== undefined) {
			editor.direction = aim.direction;
		}
		editor.place(beat, start.x, start.y, { angleOffset: aim?.angleOffset });
	}

	function turnTo(aim: Aim): void {
		const message = editor.aimNotes(aim);
		if (message) {
			showToast(message);
		}
	}

	/** Only walls for Mapping Extensions end where the drag did; the others reach up as high as they can. */
	function placeWall(start: Cell, end: Cell): void {
		let top = start.y;
		if (editor.isExtended) {
			top = end.y;
		}
		const grid = editor.placementGrid || usualGrid;
		editor.placeWall(beat, wallBetween(grid, start, { x: end.x, y: top }));
	}

	/** One that was only clicked is selected alone; until then it may have been the start of a drag. */
	function drop(object: Note | Bomb, { x, y, isAdding }: Press, end: Cell): void {
		if (end.x !== x || end.y !== y) {
			editor.moveSelection(0, end.x - x, end.y - y);
			return;
		}
		if (!isAdding) {
			editor.selectOnly(object);
		}
	}

	function cancel(): void {
		pressed = undefined;
		drawn = undefined;
	}

	function pointedObject(): Note | Bomb | undefined {
		if (hovered === undefined) {
			return undefined;
		}
		return objectIn(hovered.x, hovered.y);
	}

	function wheel(event: WheelEvent): void {
		let object: Note | Bomb | Wall | undefined = pointedObject();
		if (object === undefined && hovered !== undefined) {
			object = wallIn(hovered.x, hovered.y);
		}
		objectWheel.handle(editor, event, object);
	}

	/** Browsers scroll by themselves after a press of the middle button. */
	function preventAutoscroll(event: MouseEvent): void {
		if (event.button === middleButton) {
			event.preventDefault();
		}
	}

	$effect(() => {
		const { pointers } = editor;
		pointers.add(pointedObject);
		return () => void pointers.delete(pointedObject);
	});

	/** Keyboard users press a cell like a click. */
	function activate(event: MouseEvent, x: number, y: number): void {
		if (event.detail !== 0) {
			return;
		}
		const object = objectIn(x, y);
		if (object !== undefined) {
			editor.selectOnly(object);
			return;
		}
		if (editor.tool === 'wall') {
			placeWall({ x, y }, { x, y });
			return;
		}
		editor.place(beat, x, y);
	}
</script>

<svelte:window onpointermove={drag} onpointerup={release} onpointercancel={cancel} />

<div
	role="group"
	aria-label="Note grid at the cursor"
	class={[
		'absolute inset-0 overflow-hidden',
		isMoving ? 'pointer-events-auto cursor-grabbing' : 'pointer-events-none'
	]}
	onwheel={wheel}
>
	{#each cells as { x, y, left, top, width, height } (`${x}/${y}`)}
		{const object = $derived(objectIn(x, y))}
		{const ghost = $derived(ghostIn(x, y))}
		<button
			type="button"
			data-cell="{x}/{y}"
			class={[
				'pointer-events-auto absolute grid touch-none place-items-center select-none',
				cursorOver(object),
				'before:absolute before:inset-[3%] before:rounded-[14%] before:border before:transition-colors',
				wallIn(x, y)
					? 'before:border-hand-left before:bg-hand-left/15'
					: 'before:border-white/25 before:bg-white/3',
				(isTarget(x, y) || ghost) && 'before:border-white/70 before:bg-white/12',
				object && editor.selection.has(object) && 'before:border-3 before:border-white'
			]}
			style:left="{left}px"
			style:top="{top}px"
			style:width="{width}px"
			style:height="{height}px"
			aria-label="Column {x + 1}, row {y + 1}: {nameOf(object)}"
			onpointerdown={(event) => {
				press(event, x, y);
				event.currentTarget.releasePointerCapture(event.pointerId);
			}}
			onmousedown={preventAutoscroll}
			onpointerenter={() => (hovered = { x, y })}
			onpointerleave={() => (hovered = undefined)}
			onclick={(event) => activate(event, x, y)}
			oncontextmenu={(event) => event.preventDefault()}
		>
			{#if ghost}
				<NoteGhost
					{ghost}
					colors={editor.content.colors}
					isClear={drawn !== undefined || landing.length > 0}
				/>
			{/if}
		</button>
	{/each}
</div>
