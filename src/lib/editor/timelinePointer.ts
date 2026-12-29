/** What pressing and dragging on the timeline does. */
import type { LevelObject } from '#lib/level/index.ts';
import type { EditorState } from './editorState.svelte';
import {
	itemAt,
	itemsInside,
	labelWidth,
	missedSpotAt,
	secondsAtX,
	type Box,
	type View
} from './timelineDrawing';
import type { Item, TimelineModel } from './timelineModel';

export interface Point {
	x: number;
	y: number;
}

export interface Drag {
	move(point: Point): void;
	/** The end of the drag, or of a click that never became one. */
	release(point: Point, moved: boolean): void;
}

export interface Surroundings {
	editor: EditorState;
	view: View;
	model: TimelineModel;
	/** The box that is being dragged, to draw it. */
	showArea(area: Box | undefined): void;
}

export const middleButton = 1;

let dragCount = 0;

function boxBetween(first: Point, second: Point): Box {
	return {
		left: Math.min(first.x, second.x),
		top: Math.min(first.y, second.y),
		right: Math.max(first.x, second.x),
		bottom: Math.max(first.y, second.y)
	};
}

function beatAtX(surroundings: Surroundings, x: number): number {
	const { editor, view } = surroundings;
	return editor.snapped(view.tempo.beat(secondsAtX(view, x)));
}

/** Slides the song along with the pointer. */
function slideDrag({ editor, view }: Surroundings, start: Point): Drag {
	return {
		move(point) {
			editor.playback.seek(view.cursorSeconds - (point.x - start.x) / view.zoom);
		},
		release() {}
	};
}

/** Dragging the ruler slides the song along; with Shift it marks a span. */
function rulerDrag(surroundings: Surroundings, start: Point, marking: boolean): Drag {
	const { editor, view } = surroundings;
	const slide = slideDrag(surroundings, start);
	const snappedSeconds = (x: number) => view.tempo.seconds(beatAtX(surroundings, x));
	const first = snappedSeconds(start.x);
	return {
		move(point) {
			if (!marking) {
				slide.move(point);
				return;
			}
			const other = snappedSeconds(point.x);
			editor.span = {
				firstSeconds: Math.min(first, other),
				endSeconds: Math.max(first, other)
			};
		},
		release(point, moved) {
			if (!moved && !marking) {
				editor.playback.seek(snappedSeconds(point.x));
			}
		}
	};
}

/** For those who only look: a click goes there, dragging marks a span. */
export function pressToLook(
	surroundings: Surroundings,
	point: Point,
	event: PointerEvent
): Drag | undefined {
	if (event.button === middleButton) {
		return slideDrag(surroundings, point);
	}
	if (point.x < labelWidth || event.button !== 0) {
		return undefined;
	}
	const { editor, view } = surroundings;
	const marking = rulerDrag(surroundings, point, true);
	return {
		move(next) {
			marking.move(next);
		},
		release(end, moved) {
			if (!moved) {
				editor.playback.seek(secondsAtX(view, end.x));
			}
		}
	};
}

/** Moves the selection by whole grid lines, and notes also from column to column. */
function moveDrag(surroundings: Surroundings, start: Point, grabbed: Item): Drag {
	const { editor, view } = surroundings;
	const moveBy = editor.startMoving(`timeline-drag-${dragCount++}`);
	let last = '0/0';
	return {
		move(point) {
			const startBeat = view.tempo.beat(secondsAtX(view, start.x));
			const beat = view.tempo.beat(secondsAtX(view, point.x));
			const beats = editor.snapped(grabbed.beat + beat - startBeat) - grabbed.beat;
			let columns = 0;
			if (editor.mode === 'notes' && !editor.elements.active) {
				columns = Math.round((point.y - start.y) / view.laneHeight);
			}
			if (`${beats}/${columns}` === last) {
				return;
			}
			last = `${beats}/${columns}`;
			moveBy(beats, columns);
		},
		release() {}
	};
}

/** A cue that is only clicked is shown at the moment it has done its work. */
function cueDrag(surroundings: Surroundings, start: Point, grabbed: Item, adding: boolean): Drag {
	const drag = moveDrag(surroundings, start, grabbed);
	return {
		move(point) {
			drag.move(point);
		},
		release(_, moved) {
			if (!moved && !adding) {
				surroundings.editor.elements.showCue(grabbed.object);
			}
		}
	};
}

function placeAt(surroundings: Surroundings, point: Point): void {
	const { editor, view } = surroundings;
	const lane = Math.floor((point.y - view.lanesTop) / view.laneHeight);
	const beat = beatAtX(surroundings, point.x);
	if (editor.elements.active) {
		editor.seekBeat(beat);
		return;
	}
	if (editor.mode === 'notes' && lane < 4) {
		editor.place(beat, lane, 0);
		return;
	}
	const track = editor.tracks[lane];
	if (editor.mode === 'lights' && track !== undefined) {
		editor.placeLight(track, beat);
	}
}

function areaDrag(surroundings: Surroundings, start: Point, adding: boolean): Drag {
	const { editor, view, model } = surroundings;
	let kept: LevelObject[] = [];
	if (adding) {
		kept = [...editor.timelineSelection];
	}
	return {
		move(point) {
			const area = boxBetween(start, point);
			surroundings.showArea(area);
			editor.timelineSelection = new Set([...kept, ...itemsInside(view, model, area)]);
		},
		release(point, moved) {
			surroundings.showArea(undefined);
			if (moved) {
				return;
			}
			if (editor.timelineSelection.size > 0 && !adding) {
				editor.timelineSelection = new Set();
				return;
			}
			placeAt(surroundings, point);
		}
	};
}

export function pressTimeline(
	surroundings: Surroundings,
	point: Point,
	event: PointerEvent
): Drag | undefined {
	const { editor, view, model } = surroundings;
	if (event.button === middleButton) {
		return slideDrag(surroundings, point);
	}
	if (point.x < labelWidth) {
		return undefined;
	}
	const spot = missedSpotAt(view, editor.missedSpots, point.x, point.y);
	if (spot !== undefined) {
		editor.seekBeat(spot.beat);
		editor.mode = 'notes';
		return undefined;
	}
	if (point.y < view.lanesTop) {
		return rulerDrag(surroundings, point, event.shiftKey);
	}
	const hit = itemAt(view, model, point.x, point.y);
	const adding = event.ctrlKey || event.metaKey || event.shiftKey;
	if (event.button === 2) {
		if (hit !== undefined) {
			editor.select(hit.object, false);
			editor.deleteSelection();
		}
		return undefined;
	}
	if (hit === undefined) {
		return areaDrag(surroundings, point, adding);
	}
	editor.select(hit.object, adding);
	if (editor.elements.active) {
		return cueDrag(surroundings, point, hit, adding);
	}
	return moveDrag(surroundings, point, hit);
}
