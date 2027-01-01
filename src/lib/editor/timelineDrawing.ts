/** Draws the timeline on a canvas. */
import type { TempoMap, LevelObject } from '#lib/level/index.ts';
import { peaksPerSecond, type Section } from './media';
import type { SpectrogramTile } from './spectrogram/spectrogramPicture';
import type { MissedSpot } from './missedSpots';
import type { Item, TimelineModel } from './timelineModel';

export const labelWidth = 120;
export const rulerHeight = 26;
export const waveHeight = 44;
export const waveBottom = rulerHeight + waveHeight;
export const spectrogramHeight = 88;
/** The share of the view that lies before the cursor. */
const cursorShare = 0.3;
const usualFont = '11px system-ui, sans-serif';
const itemSizes = { smallest: 14, largest: 22 };

export interface View {
	width: number;
	/** Of all lanes together, of which only a part may be in sight. */
	height: number;
	/** How far the lanes are scrolled, and how much of them is in sight. */
	scrollTop: number;
	shownHeight: number;
	/** Pixels per second. */
	zoom: number;
	cursorSeconds: number;
	/** Below the ruler, the waveform and the spectrogram if there is one. */
	lanesTop: number;
	laneHeight: number;
	snap: number;
	tempo: TempoMap;
}

export function startSeconds(view: View): number {
	return view.cursorSeconds - ((view.width - labelWidth) * cursorShare) / view.zoom;
}

export function xOfSeconds(view: View, seconds: number): number {
	return labelWidth + (seconds - startSeconds(view)) * view.zoom;
}

export function secondsAtX(view: View, x: number): number {
	return startSeconds(view) + (x - labelWidth) / view.zoom;
}

export function xOfBeat(view: View, beat: number): number {
	return xOfSeconds(view, view.tempo.seconds(beat));
}

function itemSizeOf(view: View): number {
	return Math.min(itemSizes.largest, Math.max(itemSizes.smallest, view.laneHeight - 14));
}

export interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export function itemBox(view: View, item: Item): Box {
	const itemSize = itemSizeOf(view);
	const left = xOfBeat(view, item.beat);
	const top = view.lanesTop + item.lane * view.laneHeight;
	let right = left + itemSize / 2;
	let bottom = top + view.laneHeight;
	if (item.glyph === 'wall' || item.glyph === 'light') {
		right = Math.max(right, xOfBeat(view, item.endBeat));
	}
	if (item.glyph === 'wall') {
		bottom = top + view.laneHeight * item.lanes;
	}
	return { left: left - itemSize / 2, top, right, bottom };
}

/** Marks of missed places lie along the lower edge of the waveform. */
const missedMark = { width: 10, height: 6, reach: 8 };

export function missedSpotAt(
	view: View,
	spots: MissedSpot[],
	x: number,
	y: number
): MissedSpot | undefined {
	if (y < waveBottom - missedMark.height - 4 || y >= waveBottom) return undefined;
	return spots.find((spot) => Math.abs(xOfSeconds(view, spot.seconds) - x) <= missedMark.reach);
}

/** The topmost item at a point. */
export function itemAt(view: View, model: TimelineModel, x: number, y: number): Item | undefined {
	return model.items.findLast((item) => {
		const box = itemBox(view, item);
		return x >= box.left && x <= box.right && y >= box.top && y < box.bottom;
	});
}

export function itemsInside(view: View, model: TimelineModel, area: Box): LevelObject[] {
	return model.items
		.filter((item) => {
			const x = xOfBeat(view, item.beat);
			const y = view.lanesTop + (item.lane + 0.5) * view.laneHeight;
			return x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;
		})
		.map((item) => item.object);
}

function drawGridLines(context: CanvasRenderingContext2D, view: View): void {
	const first = Math.max(0, Math.floor(view.tempo.beat(startSeconds(view))));
	const last = view.tempo.beat(secondsAtX(view, view.width));
	const beatPixels = xOfBeat(view, first + 1) - xOfBeat(view, first);
	let divisions = view.snap;
	while (divisions > 1 && beatPixels / divisions < 6) {
		divisions = Math.floor(divisions / 2);
	}
	const count = Math.min(5000, Math.ceil((last - first) * divisions));
	for (let line = 0; line <= count; line++) {
		const beat = first + line / divisions;
		const x = xOfBeat(view, beat);
		if (x < labelWidth) {
			continue;
		}
		let color = '#141a2e';
		if (line % divisions === 0) {
			color = '#2b3352';
		}
		if (Number.isInteger(beat) && beat % 4 === 0) {
			color = '#5d6aa6';
			context.fillStyle = '#a3a8c9';
			context.fillText(String(beat), x + 4, 10);
		}
		context.fillStyle = color;
		context.fillRect(Math.round(x), rulerHeight, 1, view.height - rulerHeight);
	}
}

/** Every other bar and what lies before the song, so that both show at a glance. */
function drawBackground(context: CanvasRenderingContext2D, view: View): void {
	const beatsPerPair = 8;
	const firstPair = Math.floor(Math.max(0, view.tempo.beat(startSeconds(view))) / beatsPerPair);
	const lastBeat = view.tempo.beat(secondsAtX(view, view.width));
	context.fillStyle = 'rgba(120, 140, 220, 0.06)';
	for (let beat = firstPair * beatsPerPair; beat < lastBeat; beat += beatsPerPair) {
		const left = xOfBeat(view, beat);
		context.fillRect(left, rulerHeight, xOfBeat(view, beat + 4) - left, view.height);
	}
	const songStart = xOfSeconds(view, 0);
	if (songStart > labelWidth) {
		context.fillStyle = '#0d1120';
		context.fillRect(labelWidth, 0, songStart - labelWidth, view.height);
	}
}

const playedColor = '#ff2d8e';
const comingColor = '#1fb4e6';

function drawWave(context: CanvasRenderingContext2D, view: View, peaks: Float32Array): void {
	const middle = rulerHeight + waveHeight / 2;
	const cursor = xOfSeconds(view, view.cursorSeconds);
	context.fillStyle = playedColor;
	for (let x = labelWidth; x < view.width; x++) {
		if (x >= cursor) {
			context.fillStyle = comingColor;
		}
		const from = Math.floor(secondsAtX(view, x) * peaksPerSecond);
		const to = Math.max(from + 1, Math.floor(secondsAtX(view, x + 1) * peaksPerSecond));
		if (from < 0 || from >= peaks.length) {
			continue;
		}
		const peak = peaks.subarray(from, to).reduce((loudest, value) => Math.max(loudest, value), 0);
		const half = (peak * (waveHeight - 4)) / 2;
		context.fillRect(x, middle - half, 1, Math.max(1, 2 * half));
	}
}

/** Tiles end on whole pixels, so that no line shows between them. */
function drawSpectrogram(
	context: CanvasRenderingContext2D,
	view: View,
	tiles: SpectrogramTile[]
): void {
	for (const { picture, startSeconds, endSeconds } of tiles) {
		const left = Math.round(xOfSeconds(view, startSeconds));
		const right = Math.round(xOfSeconds(view, endSeconds));
		if (right > labelWidth && left < view.width) {
			context.drawImage(picture, left, waveBottom, right - left, view.lanesTop - waveBottom);
		}
	}
}

const arrows = [
	[0, -1],
	[0, 1],
	[-1, 0],
	[1, 0],
	[-0.7, -0.7],
	[0.7, -0.7],
	[-0.7, 0.7],
	[0.7, 0.7]
];

/** The point at x and y is the middle of the note or bomb. */
interface Spot {
	x: number;
	y: number;
	size: number;
}

function drawNote(context: CanvasRenderingContext2D, item: Item, { x, y, size }: Spot): void {
	context.fillStyle = item.color;
	context.beginPath();
	context.roundRect(x - size / 2, y - size / 2, size, size, size * 0.2);
	context.fill();
	context.fillStyle = '#ffffff';
	context.beginPath();
	const arrow = arrows[item.value];
	if (arrow === undefined) {
		context.arc(x, y, size * 0.18, 0, 2 * Math.PI);
		context.fill();
		return;
	}
	const turn = ((item.angleOffset || 0) * Math.PI) / 180;
	const [across, down] = [arrow[0] * size, arrow[1] * size];
	const stepX = across * Math.cos(turn) + down * Math.sin(turn);
	const stepY = down * Math.cos(turn) - across * Math.sin(turn);
	// Clearly longer than wide, or its other corners look like the tip at some angles
	context.moveTo(x + stepX * 0.4, y + stepY * 0.4);
	context.lineTo(x - stepY * 0.22 - stepX * 0.26, y + stepX * 0.22 - stepY * 0.26);
	context.lineTo(x + stepY * 0.22 - stepX * 0.26, y - stepX * 0.22 - stepY * 0.26);
	context.fill();
}

function drawBomb(context: CanvasRenderingContext2D, item: Item, { x, y, size }: Spot): void {
	context.fillStyle = item.color;
	context.beginPath();
	context.arc(x, y, size * 0.4, 0, 2 * Math.PI);
	context.fill();
}

function drawArc(context: CanvasRenderingContext2D, view: View, item: Item): void {
	const [from, to] = [xOfBeat(view, item.beat), xOfBeat(view, item.endBeat)];
	const top = view.lanesTop + (item.lane + 0.5) * view.laneHeight;
	const bottom = view.lanesTop + (item.lanes + 0.5) * view.laneHeight;
	context.beginPath();
	context.moveTo(from, top);
	context.bezierCurveTo((from + to) / 2, top - 8, (from + to) / 2, bottom - 8, to, bottom);
	// A dark rim keeps it apart from walls and other lines
	context.strokeStyle = '#080b16';
	context.lineWidth = 7;
	context.stroke();
	context.strokeStyle = item.color;
	context.lineWidth = 4;
	context.stroke();
	context.lineWidth = 1;
}

/** Diagonal lines over a box, only where the view shows it. */
function drawStripes(context: CanvasRenderingContext2D, view: View, box: Box): void {
	const spacing = 12;
	const height = box.bottom - box.top;
	const hidden = Math.max(0, Math.floor((labelWidth - height - box.left) / spacing));
	const last = Math.min(box.right, view.width) + height;
	context.beginPath();
	for (let x = box.left + hidden * spacing; x < last; x += spacing) {
		context.moveTo(x, box.top);
		context.lineTo(x - height, box.bottom);
	}
	context.stroke();
}

function drawWall(context: CanvasRenderingContext2D, view: View, item: Item): void {
	const box = itemBox(view, item);
	const left = xOfBeat(view, item.beat);
	const top = box.top + 3;
	const width = box.right - left;
	const height = box.bottom - box.top - 6;
	context.save();
	context.beginPath();
	context.roundRect(left, top, width, height, 4);
	context.clip();
	context.fillStyle = item.color;
	context.globalAlpha = 0.34;
	context.fillRect(left, top, width, height);
	context.strokeStyle = item.color;
	context.globalAlpha = 0.5;
	context.lineWidth = 3;
	drawStripes(context, view, { left, top, right: box.right, bottom: top + height });
	context.globalAlpha = 1;
	// Half of the line lies outside and is clipped.
	context.lineWidth = 4;
	context.beginPath();
	context.roundRect(left, top, width, height, 4);
	context.stroke();
	context.restore();
}

function drawLight(context: CanvasRenderingContext2D, view: View, item: Item): void {
	const left = xOfBeat(view, item.beat);
	const top = view.lanesTop + item.lane * view.laneHeight + 3;
	const height = view.laneHeight - 6;
	const width = Math.max(8, xOfBeat(view, item.endBeat) - left);
	context.globalAlpha = Math.min(1, 0.35 + item.brightness * 0.6);
	context.fillStyle = item.color;
	if (item.style === 'fade') {
		const gradient = context.createLinearGradient(left, 0, left + Math.max(width, 24), 0);
		gradient.addColorStop(0, item.color);
		gradient.addColorStop(1, `${item.color}00`);
		context.fillStyle = gradient;
		context.fillRect(left, top, Math.max(width, 24), height);
		context.globalAlpha = 1;
		return;
	}
	if (item.style === 'transition') {
		context.beginPath();
		context.moveTo(left, top);
		context.lineTo(left + 7, top + height / 2);
		context.lineTo(left, top + height);
		context.lineTo(left - 7, top + height / 2);
		context.fill();
		context.globalAlpha = 1;
		return;
	}
	context.fillRect(left, top, width, height);
	context.globalAlpha = 1;
	if (item.style === 'flash') {
		context.fillStyle = '#ffffff';
		context.fillRect(left, top, 2, height);
	}
}

function drawItem(context: CanvasRenderingContext2D, view: View, item: Item): void {
	const x = xOfBeat(view, item.beat);
	const y = view.lanesTop + (item.lane + 0.5) * view.laneHeight;
	const size = itemSizeOf(view);
	if (item.glyph === 'note') {
		drawNote(context, item, { x, y, size });
		return;
	}
	if (item.glyph === 'bomb') {
		drawBomb(context, item, { x, y, size });
		return;
	}
	if (item.glyph === 'arc') {
		drawArc(context, view, item);
		return;
	}
	if (item.glyph === 'wall') {
		drawWall(context, view, item);
		return;
	}
	if (item.glyph === 'light') {
		drawLight(context, view, item);
		return;
	}
	if (item.glyph === 'chain') {
		context.fillStyle = item.color;
		context.fillRect(x + size / 2 + 2, y - 5, 4, 10);
		context.fillRect(x + size / 2 + 8, y - 5, 4, 10);
		return;
	}
	if (item.glyph === 'value') {
		context.fillStyle = item.color;
		const text = item.text || String(item.value);
		context.fillText(text, x - context.measureText(text).width / 2, y + 4);
		return;
	}
	context.strokeStyle = item.color;
	context.strokeRect(x - 4, y - 4, 8, 8);
}

/** Somebody else who has the same difficulty open. */
export interface Neighbour {
	name: string;
	color: string;
	seconds: number;
	selection: ReadonlySet<LevelObject>;
}

export interface Scene {
	view: View;
	model: TimelineModel;
	selection: ReadonlySet<LevelObject>;
	peaks: Float32Array | undefined;
	/** Empty while it is hidden or not worked out yet. */
	spectrogram: SpectrogramTile[];
	sections: Section[];
	span: { firstSeconds: number; endSeconds: number } | undefined;
	/** The box being dragged to select. */
	area: Box | undefined;
	/** The lane whose name the pointer is on, or -1. */
	hoveredLane: number;
	/** Only while several people edit the level. */
	neighbours?: Neighbour[];
	/** Draws what lies over the song, such as the marks of comments. */
	drawMarks?: (context: CanvasRenderingContext2D) => void;
	missed?: MissedSpot[];
	/** What is being dragged in, where it would land. */
	ghost?: { beat: number; model: TimelineModel };
}

/** The first and the last lane in sight. */
function shownLanes({ scrollTop, shownHeight, lanesTop, laneHeight }: View): [number, number] {
	const laneAt = (y: number) => Math.floor((y - lanesTop) / laneHeight);
	return [laneAt(scrollTop), laneAt(scrollTop + shownHeight)];
}

/** Arcs and walls can reach over several lanes. */
function endLaneOf({ glyph, lane, lanes }: Item): number {
	if (glyph === 'arc') {
		return lanes;
	}
	if (glyph === 'wall') {
		return lane + lanes - 1;
	}
	return lane;
}

/** Around something that is selected. */
function drawFrame(context: CanvasRenderingContext2D, box: Box, color: string): void {
	context.strokeStyle = color;
	context.lineWidth = 2;
	context.beginPath();
	context.roundRect(
		box.left - 3,
		box.top + 3,
		box.right - box.left + 6,
		box.bottom - box.top - 6,
		5
	);
	context.stroke();
	context.lineWidth = 1;
}

/** Where the others are in the song. */
function drawNeighbours(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, neighbours = [] } = scene;
	for (const { name, color, seconds } of neighbours) {
		const x = xOfSeconds(view, seconds);
		const width = context.measureText(name).width + 8;
		context.fillStyle = color;
		context.fillRect(x - 1, rulerHeight, 2, view.height - rulerHeight);
		context.fillRect(x - 1, rulerHeight, width, 14);
		context.fillStyle = '#080b16';
		context.fillText(name, x + 3, rulerHeight + 11);
	}
}

function drawItems(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, model, selection, neighbours = [] } = scene;
	const [firstLane, lastLane] = shownLanes(view);
	const first = view.tempo.beat(startSeconds(view)) - 1;
	const last = view.tempo.beat(secondsAtX(view, view.width)) + 1;
	for (const item of model.items) {
		if (item.endBeat < first || item.beat > last) {
			continue;
		}
		const endLane = endLaneOf(item);
		if (Math.max(item.lane, endLane) < firstLane || Math.min(item.lane, endLane) > lastLane) {
			continue;
		}
		drawItem(context, view, item);
		for (const neighbour of neighbours) {
			if (neighbour.selection.has(item.object)) {
				drawFrame(context, itemBox(view, item), neighbour.color);
			}
		}
		if (selection.has(item.object)) {
			drawFrame(context, itemBox(view, item), '#ffffff');
		}
	}
}

function drawSections(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, sections } = scene;
	for (const section of sections) {
		const x = xOfSeconds(view, section.seconds);
		context.fillStyle = '#ffc45c';
		context.fillRect(x, 13, 1, waveHeight + 13);
		context.fillText(section.name, x + 4, 23);
	}
}

function drawMissed(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, missed = [] } = scene;
	const bottom = waveBottom - 1;
	context.fillStyle = '#ffc45c';
	for (const spot of missed) {
		const x = xOfSeconds(view, spot.seconds);
		context.beginPath();
		context.moveTo(x - missedMark.width / 2, bottom);
		context.lineTo(x + missedMark.width / 2, bottom);
		context.lineTo(x, bottom - missedMark.height);
		context.fill();
	}
}

function drawSpan(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, span } = scene;
	if (span === undefined) {
		return;
	}
	const [left, right] = [xOfSeconds(view, span.firstSeconds), xOfSeconds(view, span.endSeconds)];
	context.fillStyle = 'rgba(70, 168, 255, 0.18)';
	context.fillRect(left, 0, right - left, view.height);
}

/** The beat as people count it, without the noise of thirds. */
function beatText(beat: number): string {
	return `Beat ${Number(beat.toFixed(2))}`;
}

function drawGhost(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, ghost } = scene;
	if (ghost === undefined) {
		return;
	}
	const x = Math.round(xOfBeat(view, ghost.beat));
	context.save();
	context.globalAlpha = 0.75;
	for (const item of ghost.model.items) {
		drawItem(context, view, item);
		drawFrame(context, itemBox(view, item), '#1fd0ff');
	}
	context.restore();
	context.fillStyle = '#1fd0ff';
	context.fillRect(x - 1, 0, 2, view.height);
	context.font = 'bold 13px system-ui, sans-serif';
	const text = beatText(ghost.beat);
	context.beginPath();
	context.roundRect(x, 1, context.measureText(text).width + 14, 20, [0, 5, 5, 0]);
	context.fill();
	context.fillStyle = '#080b16';
	context.fillText(text, x + 7, 15);
	context.font = usualFont;
}

function drawLabels(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, model, hoveredLane } = scene;
	context.fillStyle = '#131628';
	context.fillRect(0, 0, labelWidth, view.height);
	context.fillStyle = '#a3a8c9';
	context.fillText('Beat', 8, 16);
	context.fillText('Song', 8, rulerHeight + waveHeight / 2 + 4);
	if (view.lanesTop > waveBottom) {
		context.fillText('High', 8, waveBottom + 14);
		context.fillText('Low', 8, view.lanesTop - 6);
	}
	const [firstLane, lastLane] = shownLanes(view);
	const end = Math.min(model.labels.length, lastLane + 1);
	for (let lane = Math.max(0, firstLane); lane < end; lane++) {
		const top = view.lanesTop + lane * view.laneHeight;
		context.fillStyle = '#a3a8c9';
		if (lane === hoveredLane) {
			context.fillStyle = '#2e3355';
			context.fillRect(0, top, labelWidth, view.laneHeight);
			context.fillStyle = '#ffffff';
		}
		context.fillText(model.labels[lane], 8, top + view.laneHeight / 2 + 4, labelWidth - 12);
		context.fillStyle = '#2e3355';
		context.fillRect(0, top, view.width, 1);
	}
}

/** The canvas covers what is in sight, however many lanes there are. */
export function drawTimeline(context: CanvasRenderingContext2D, scene: Scene): void {
	const { view, peaks, spectrogram, area } = scene;
	context.clearRect(0, 0, view.width, view.shownHeight);
	context.save();
	context.translate(0, -view.scrollTop);
	context.font = usualFont;
	drawBackground(context, view);
	drawSpectrogram(context, view, spectrogram);
	drawGridLines(context, view);
	if (peaks !== undefined) {
		drawWave(context, view, peaks);
	}
	drawSpan(context, scene);
	drawSections(context, scene);
	drawMissed(context, scene);
	scene.drawMarks?.(context);
	drawItems(context, scene);
	drawNeighbours(context, scene);
	drawGhost(context, scene);
	drawLabels(context, scene);
	const cursor = xOfSeconds(view, view.cursorSeconds);
	context.fillStyle = '#ffffff';
	context.fillRect(cursor - 1, 0, 2, view.height);
	context.beginPath();
	context.moveTo(cursor - 6, 0);
	context.lineTo(cursor + 6, 0);
	context.lineTo(cursor, 9);
	context.fill();
	if (area !== undefined) {
		context.strokeStyle = '#46a8ff';
		context.strokeRect(area.left, area.top, area.right - area.left, area.bottom - area.top);
	}
	context.restore();
}
