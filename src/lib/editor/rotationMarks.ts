/** Shows in the timeline where objects begin to come from another side. */
import type { Beatmap } from '#lib/level/index.ts';
import { degreesText, laneChanges } from './laneEditing';
import { labelWidth, rulerHeight, xOfBeat, type View } from './timelineDrawing';

const markColor = '#7ee0c3';
const textColor = '#06251c';
const labelHeight = 15;
const labelPadding = 5;

/** With an arrow to the side they come from. */
export function rotationLabel(rotation: number): string {
	if (rotation === 0) {
		return '↑ 0°';
	}
	if (rotation < 0) {
		return `↶ ${degreesText(-rotation)}`;
	}
	return `↷ ${degreesText(rotation)}`;
}

/** Labels that would lie over the one before are left out; their lines stay. */
export function drawRotationMarks(
	context: CanvasRenderingContext2D,
	view: View,
	beatmap: Beatmap
): void {
	let freeFrom = labelWidth;
	for (const { beat, rotation } of laneChanges(beatmap)) {
		const x = Math.round(xOfBeat(view, beat));
		if (x < labelWidth || x > view.width) {
			continue;
		}
		context.fillStyle = markColor;
		context.fillRect(x, rulerHeight, 1, view.height - rulerHeight);
		if (x < freeFrom) {
			continue;
		}
		const text = rotationLabel(rotation);
		const width = context.measureText(text).width + 2 * labelPadding;
		context.beginPath();
		context.roundRect(x, rulerHeight, width, labelHeight, [0, 4, 4, 0]);
		context.fill();
		context.fillStyle = textColor;
		context.fillText(text, x + labelPadding, rulerHeight + 11);
		freeFrom = x + width + 2;
	}
}
