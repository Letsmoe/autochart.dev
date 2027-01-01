/** Putting patterns into the level, by a press at the cursor or by dragging them onto the timeline. */
import { emptyBeatmap } from '#lib/level/index.ts';
import { insertPattern, type Insertion } from '#lib/patterns/clipping.ts';
import type { PatternContent } from '#lib/shared/patterns.ts';
import type { EditorState } from './editorState.svelte';
import { noteModel, type TimelineModel } from './timelineModel';

const dragType = 'application/x-autochart-pattern';

interface Dragged extends Insertion {
	content: PatternContent;
}

/** The dragged pattern where it would land. */
export interface PatternGhost {
	beat: number;
	model: TimelineModel;
}

/** Browsers tell what is dragged only when it is dropped. */
let current: Dragged | undefined;

export function placePattern(
	editor: EditorState,
	{ content, ...insertion }: Dragged,
	beat: number
): void {
	const { beatmap } = editor.difficulty;
	const { beatsPerMinute } = editor.level.info;
	editor.apply(insertPattern(beatmap, beatsPerMinute, content, beat, insertion));
	editor.selectedByHand = true;
}

const imageSize = 44;

/** A small note beside the pointer, so that the timeline below stays in sight. */
function dragImage(): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = imageSize;
	canvas.height = imageSize;
	const context = canvas.getContext('2d') as CanvasRenderingContext2D;
	context.fillStyle = '#1fb4e6';
	context.beginPath();
	context.roundRect(imageSize - 24, imageSize - 24, 22, 22, 5);
	context.fill();
	context.fillStyle = '#ffffff';
	context.fillRect(imageSize - 14.5, imageSize - 19, 3, 12);
	context.fillRect(imageSize - 19, imageSize - 14.5, 12, 3);
	return canvas;
}

export function startPatternDrag(event: DragEvent, dragged: Dragged): void {
	if (event.dataTransfer === null) return;
	event.dataTransfer.setData(dragType, '');
	event.dataTransfer.effectAllowed = 'copy';
	event.dataTransfer.setDragImage(dragImage(), 0, 0);
	current = dragged;
	event.target?.addEventListener('dragend', () => (current = undefined), { once: true });
}

/** The pattern that is over the timeline, which lets the browser drop it there. */
export function patternOver(event: DragEvent): Dragged | undefined {
	if (current === undefined || !event.dataTransfer?.types.includes(dragType)) return undefined;
	event.preventDefault();
	event.dataTransfer.dropEffect = 'copy';
	return current;
}

export function ghostOf(
	editor: EditorState,
	{ content, mirrored }: Dragged,
	beat: number
): PatternGhost {
	const { beatsPerMinute } = editor.level.info;
	const { beatmap } = insertPattern(emptyBeatmap(), beatsPerMinute, content, beat, { mirrored });
	return { beat, model: noteModel(beatmap, editor.content.colors, editor.columnSpan) };
}
