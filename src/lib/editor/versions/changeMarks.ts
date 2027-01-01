/** Shows in the timeline what a comparison of two versions found in the current difficulty. */
import { listNames, listOf } from '#lib/editor/operations.ts';
import {
	emptyBeatmap,
	TempoMap,
	type Beatmap,
	type Level,
	type LevelObject
} from '#lib/level/index.ts';
import { keyOf } from '#lib/preview/levelChoice.ts';
import type { DifficultyChanges } from '#lib/versions/compare.ts';
import type { EditorState } from '../editorState.svelte';
import { itemBox, labelWidth, rulerHeight, xOfBeat, type View } from '../timelineDrawing';
import { lightModel, noteModel, type TimelineModel } from '../timelineModel';

export const changeColors = { added: '#4ade80', removed: '#ff4d5e', changed: '#ffc45c' };

/** Drawn onto the timeline under its items. */
export type TimelineMarks = (context: CanvasRenderingContext2D, view: View) => void;

export type ChangeKind = keyof typeof changeColors;
type Marked = Record<ChangeKind, Beatmap>;

const kinds: ChangeKind[] = ['removed', 'changed', 'added'];

type Timed = LevelObject & { tailBeat?: number; duration?: number };
type Convert = (beat: number) => number;

/** From the beats of the grid of a version to those of the grid that the timeline shows. */
function converted(item: Timed, convert: Convert): Timed {
	const next = { ...item, beat: convert(item.beat) };
	if (item.tailBeat !== undefined) {
		next.tailBeat = convert(item.tailBeat);
	}
	if (item.duration !== undefined) {
		next.duration = convert(item.beat + item.duration) - next.beat;
	}
	return next;
}

function tempoIn(level: Level, key: string): TempoMap {
	const difficulty = level.difficulties.find((other) => keyOf(other) === key);
	return new TempoMap(level.info.beatsPerMinute, difficulty?.beatmap.bpmEvents || []);
}

function conversion(level: Level, shown: TempoMap, key: string): Convert {
	const tempo = tempoIn(level, key);
	return (beat) => shown.beat(tempo.seconds(beat));
}

/** The objects of each kind of change, as beatmaps on the grid of `shown`. */
export function markedObjects(
	changes: DifficultyChanges,
	before: Level,
	after: Level,
	shown: TempoMap
): Marked {
	const marked: Marked = {
		added: emptyBeatmap(),
		removed: emptyBeatmap(),
		changed: emptyBeatmap()
	};
	const fromBefore = conversion(before, shown, changes.key);
	const fromAfter = conversion(after, shown, changes.key);
	for (const { list, added, removed, changed } of changes.lists) {
		const move = (items: LevelObject[], convert: Convert) =>
			items.map((item) => converted(item, convert));
		Object.assign(marked.added, { [list]: move(added, fromAfter) });
		Object.assign(marked.removed, { [list]: move(removed, fromBefore) });
		Object.assign(marked.changed, {
			[list]: move(
				changed.map((pair) => pair.after),
				fromAfter
			)
		});
	}
	return marked;
}

/** The beats at which something is marked, in their order. */
export function markedBeats(marked: Marked): number[] {
	const beats = kinds.flatMap((kind) =>
		listNames.flatMap((list) => listOf(marked[kind], list).map(({ beat }) => beat))
	);
	return [...new Set(beats)].sort((first, second) => first - second);
}

function modelOf(beatmap: Beatmap, editor: EditorState): TimelineModel {
	if (editor.mode === 'lights') {
		return lightModel(beatmap, editor.shownTracks, editor.content.colors);
	}
	return noteModel(beatmap, editor.content.colors, editor.columnSpan);
}

/** Across all lanes and modes, so that no change is out of sight. */
function drawTicks(context: CanvasRenderingContext2D, view: View, beatmap: Beatmap): void {
	for (const list of listNames) {
		for (const { beat } of listOf(beatmap, list)) {
			const x = xOfBeat(view, beat);
			if (x > labelWidth && x < view.width) {
				context.fillRect(x - 2, rulerHeight - 7, 4, 7);
			}
		}
	}
}

function drawFrames(
	context: CanvasRenderingContext2D,
	view: View,
	model: TimelineModel,
	isGone: boolean
): void {
	for (const item of model.items) {
		const box = itemBox(view, item);
		if (box.right < labelWidth || box.left > view.width) {
			continue;
		}
		context.beginPath();
		context.roundRect(
			box.left - 4,
			box.top + 2,
			box.right - box.left + 8,
			box.bottom - box.top - 4,
			5
		);
		context.fill();
		context.setLineDash(isGone ? [4, 3] : []);
		context.stroke();
		context.setLineDash([]);
	}
}

export function drawChangeMarks(
	context: CanvasRenderingContext2D,
	view: View,
	marked: Marked,
	editor: EditorState
): void {
	if (editor.elements.active) {
		return;
	}
	context.save();
	context.lineWidth = 2;
	for (const kind of kinds) {
		context.strokeStyle = changeColors[kind];
		context.fillStyle = changeColors[kind];
		drawTicks(context, view, marked[kind]);
		context.fillStyle = `${changeColors[kind]}40`;
		drawFrames(context, view, modelOf(marked[kind], editor), kind === 'removed');
	}
	context.restore();
}
