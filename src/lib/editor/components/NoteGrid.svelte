<!-- @component The 4×3 grid at the cursor, laid over the 3D view: place, turn, move and remove notes and bombs. -->
<script lang="ts">
	import type { Bomb, Note, Wall } from '#lib/level/index.ts';
	import type { CellBox } from '#lib/preview/gridProjection.ts';
	import type { Cell } from '#lib/preview/noteMotion.ts';
	import { directionOfDrag } from '../dragDirection';
	import type { EditorState } from '../editorState.svelte';
	import NoteGhost from './NoteGhost.svelte';

	interface Props {
		editor: EditorState;
		cells: CellBox[];
	}

	interface Press extends Cell {
		object?: Note | Bomb;
		startX: number;
		startY: number;
	}

	let { editor, cells }: Props = $props();

	let pressed = $state.raw<Press>();
	let hovered = $state.raw<Cell>();
	/** Of the note being drawn, while the pointer is down. */
	let drawnDirection = $state<number>();

	let beat = $derived(editor.cursorBeat);
	/** Half a grid line: what is nearer to this line than to another belongs to it. */
	let tolerance = $derived(0.5 / editor.snap - 0.001);
	let here = $derived.by(() => {
		const { notes, bombs } = editor.difficulty.beatmap;
		return [...notes, ...bombs].filter((object) => Math.abs(object.beat - beat) < tolerance);
	});
	let walls = $derived(
		editor.difficulty.beatmap.walls.filter(
			(wall) => wall.beat <= beat + tolerance && wall.beat + wall.duration >= beat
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

	function objectIn(x: number, y: number): Note | Bomb | undefined {
		return here.find((item) => item.x === x && item.y === y);
	}

	function wallIn(x: number, y: number): Wall | undefined {
		return walls.find(
			(wall) => x >= wall.x && x < wall.x + wall.width && y >= wall.y && y < wall.y + wall.height
		);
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
		if (event.button !== 0) {
			return;
		}
		const object = objectIn(x, y);
		if (object !== undefined) {
			editor.select(object, event.ctrlKey || event.shiftKey);
		}
		pressed = { x, y, object, startX: event.clientX, startY: event.clientY };
	}

	function drag(event: PointerEvent): void {
		const drawsNote = editor.tool === 'left' || editor.tool === 'right';
		if (pressed === undefined || pressed.object !== undefined || !drawsNote) {
			return;
		}
		drawnDirection = directionOfDrag(
			event.clientX - pressed.startX,
			event.clientY - pressed.startY
		);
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
		const direction = drawnDirection;
		pressed = undefined;
		drawnDirection = undefined;
		if (start.object !== undefined) {
			moveBy(end.x - start.x, end.y - start.y);
			return;
		}
		if (editor.tool === 'wall') {
			editor.place(beat, Math.min(start.x, end.x), start.y, Math.abs(end.x - start.x) + 1);
			return;
		}
		if (direction !== undefined) {
			editor.direction = direction;
		}
		editor.place(beat, start.x, start.y);
	}

	function moveBy(columns: number, rows: number): void {
		if (columns !== 0 || rows !== 0) {
			editor.moveSelection(0, columns, rows);
		}
	}

	function cancel(): void {
		pressed = undefined;
		drawnDirection = undefined;
	}

	/** Keyboard users press a cell like a click. */
	function activate(event: MouseEvent, x: number, y: number): void {
		if (event.detail !== 0) {
			return;
		}
		const object = objectIn(x, y);
		if (object !== undefined) {
			editor.select(object, false);
			return;
		}
		editor.place(beat, x, y);
	}
</script>

<svelte:window onpointermove={drag} onpointerup={release} onpointercancel={cancel} />

<div
	role="group"
	aria-label="Note grid at the cursor"
	class="pointer-events-none absolute inset-0 overflow-hidden"
>
	{#each cells as { x, y, left, top, width, height } (`${x}/${y}`)}
		{const object = $derived(objectIn(x, y))}
		<button
			type="button"
			data-cell="{x}/{y}"
			class={[
				'pointer-events-auto absolute grid cursor-crosshair touch-none place-items-center select-none',
				'before:absolute before:inset-[3%] before:rounded-[14%] before:border before:transition-colors',
				wallIn(x, y)
					? 'before:border-hand-left before:bg-hand-left/15'
					: 'before:border-white/25 before:bg-white/3',
				isTarget(x, y) && 'before:border-white/70 before:bg-white/12',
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
			onpointerenter={() => (hovered = { x, y })}
			onpointerleave={() => (hovered = undefined)}
			onclick={(event) => activate(event, x, y)}
			oncontextmenu={(event) => event.preventDefault()}
		>
			{#if !object && isTarget(x, y)}
				<NoteGhost {editor} direction={drawnDirection} drawn={drawnDirection !== undefined} />
			{/if}
		</button>
	{/each}
</div>
