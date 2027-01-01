/** What the timeline shows: lanes, and on them one item for every object. */
import { endOf, runningBeats } from '#lib/elements/cueTiming.ts';
import { kindName } from '#lib/elements/kinds.ts';
import {
	isGroup,
	type Cue,
	type ElementShow,
	type StageCue,
	type Thing
} from '#lib/elements/model.ts';
import { lastColor, lastNumber } from '#lib/elements/values.ts';
import {
	columnCount,
	CutDirection,
	isDot,
	isPreciseDirection,
	turnOf,
	type Beatmap,
	type ColorBox,
	type EventGroup,
	type JumpSpeedEvent,
	type LevelObject,
	type Note
} from '#lib/level/index.ts';
import { ownCssColor, type LevelColors } from '#lib/preview/colors.ts';
import { visibleColor } from '#lib/preview/visibleColor.ts';
import { brushOfValue, trackEvents, type Track } from './lighting';

export type Glyph = 'note' | 'bomb' | 'wall' | 'arc' | 'chain' | 'light' | 'off' | 'value';
export type ItemStyle = 'plain' | 'flash' | 'fade' | 'transition';

export interface Item {
	object: LevelObject;
	glyph: Glyph;
	lane: number;
	beat: number;
	endBeat: number;
	color: string;
	/** Cut direction of a note, or the number a value event carries. */
	value: number;
	/** Of a note, in degrees counterclockwise. */
	angleOffset?: number;
	/** What a value is shown as, if not as its number. */
	text?: string;
	/** Lanes a wall covers, or the lane an arc ends on. */
	lanes: number;
	style: ItemStyle;
	brightness: number;
}

export interface TimelineModel {
	labels: string[];
	items: Item[];
	/** Of the first lane, if the lanes are columns. Mapping Extensions has some left of column 0. */
	firstColumn?: number;
}

const bombColor = '#9aa0b8';
const offColor = '#5b6080';
const valueColor = '#c9b8ff';
const jumpSpeedColor = '#7ef0c0';
const stageColor = '#ffc45c';

function item(object: LevelObject, glyph: Glyph, lane: number, color: string): Item {
	return {
		object,
		glyph,
		lane,
		color,
		beat: object.beat,
		endBeat: object.beat,
		value: 0,
		lanes: 1,
		style: 'plain',
		brightness: 1
	};
}

function jumpSpeedItem(event: JumpSpeedEvent, lane: number): Item {
	const result = item(event, 'value', lane, jumpSpeedColor);
	result.text = `${event.change}`;
	if (event.change > 0) {
		result.text = `+${event.change}`;
	}
	if (event.usePrevious === 1) {
		result.text = '=';
	}
	return result;
}

/** The first and the last column that have a lane. */
export type ColumnSpan = [number, number];

const usualSpan: ColumnSpan = [0, columnCount - 1];
/** On each side of the game's columns. What is even further out is shown on the outermost lane. */
const mostExtraLanes = 8;

/** The game's columns and as many beside them as the objects and `others` reach. */
export function columnSpanOf(beatmap: Beatmap, others: number[]): ColumnSpan {
	const { notes, bombs, walls, arcs, chains } = beatmap;
	const columns = [
		...others,
		...[notes, bombs, arcs, chains].flatMap((items) => items.map(({ x }) => x)),
		...walls.flatMap(({ x, width }) => [x, x + width - 1]),
		...arcs.map(({ tailX }) => tailX)
	];
	const [first, last] = columns.reduce(
		([lowest, highest], column) => [Math.min(lowest, column), Math.max(highest, column)],
		usualSpan
	);
	return [
		Math.max(-mostExtraLanes, Math.floor(first)),
		Math.min(columnCount - 1 + mostExtraLanes, Math.ceil(last))
	];
}

/** Arrows that only Mapping Extensions knows are shown as a turned one. */
function shownCut({ direction, angleOffset }: Note): Pick<Item, 'value' | 'angleOffset'> {
	if (!isPreciseDirection(direction)) {
		return { value: direction, angleOffset };
	}
	let value: number = CutDirection.down;
	if (isDot(direction)) {
		value = CutDirection.any;
	}
	return { value, angleOffset: turnOf(direction) + angleOffset };
}

/** With a lane for each column of the span, and one for the note jump speed if it changes. */
export function noteModel(
	beatmap: Beatmap,
	colors: LevelColors,
	[first, last]: ColumnSpan
): TimelineModel {
	const columns = last - first + 1;
	const laneOf = (column: number) => Math.min(last, Math.max(first, column)) - first;
	const saber = [colors.saberLeft, colors.saberRight];
	const items: Item[] = [
		...beatmap.walls.map((wall) => ({
			...item(wall, 'wall', laneOf(wall.x), visibleColor(ownCssColor(wall) || colors.obstacle)),
			endBeat: wall.beat + wall.duration,
			lanes: Math.min(wall.width, last + 1 - first - laneOf(wall.x))
		})),
		...beatmap.arcs.map((arc) => ({
			...item(arc, 'arc', laneOf(arc.x), visibleColor(saber[arc.color])),
			endBeat: arc.tailBeat,
			lanes: laneOf(arc.tailX)
		})),
		...beatmap.chains.map((chain) => ({
			...item(chain, 'chain', laneOf(chain.x), visibleColor(saber[chain.color])),
			endBeat: chain.tailBeat
		})),
		...beatmap.bombs.map((bomb) => item(bomb, 'bomb', laneOf(bomb.x), bombColor)),
		...beatmap.notes.map((note) => ({
			...item(note, 'note', laneOf(note.x), ownCssColor(note) || saber[note.color]),
			...shownCut(note)
		})),
		...beatmap.jumpSpeedEvents.map((event) => jumpSpeedItem(event, columns))
	];
	const labels = Array.from({ length: columns }, (_, lane) => `Column ${first + lane + 1}`);
	if (beatmap.jumpSpeedEvents.length > 0) {
		labels.push('Jump speed');
	}
	return { labels, items, firstColumn: first };
}

function lightColor(color: number, colors: LevelColors): string {
	if (color === 0) {
		return colors.environmentLeft;
	}
	if (color === 1) {
		return colors.environmentRight;
	}
	return colors.environmentWhite;
}

function basicItem(object: LevelObject, lane: number, colors: LevelColors): Item {
	const event = object as LevelObject & { value: number; floatValue: number };
	const { color, style } = brushOfValue(event.value);
	if (style === 'off') {
		return item(object, 'off', lane, offColor);
	}
	const result = item(object, 'light', lane, lightColor(color, colors));
	result.brightness = event.floatValue;
	if (style !== 'on') {
		result.style = style;
	}
	return result;
}

function groupItem(object: LevelObject, lane: number, colors: LevelColors): Item {
	const group = object as EventGroup<ColorBox>;
	const steps = group.boxes.flatMap((box) => box.steps);
	const [first] = steps;
	if (first === undefined || (steps.length === 1 && first.brightness === 0)) {
		return item(object, 'off', lane, offColor);
	}
	const last = steps[steps.length - 1];
	const result = item(object, 'light', lane, lightColor(first.color, colors));
	result.brightness = first.brightness;
	result.endBeat = group.beat + Math.max(...steps.map((step) => step.beat));
	if (first.transition === 1) {
		result.style = 'transition';
	}
	if (steps.length > 1 && last.brightness === 0) {
		result.style = 'fade';
	}
	return result;
}

function trackItem(track: Track, object: LevelObject, lane: number, colors: LevelColors): Item {
	if (track.kind === 'group') {
		return groupItem(object, lane, colors);
	}
	if (track.kind === 'light') {
		return basicItem(object, lane, colors);
	}
	if (track.kind === 'value') {
		const event = object as LevelObject & { value: number };
		return { ...item(object, 'value', lane, valueColor), value: event.value };
	}
	const boost = object as LevelObject & { on: boolean };
	if (!boost.on) {
		return item(object, 'off', lane, offColor);
	}
	return item(object, 'light', lane, colors.boostLeft);
}

/** A channel's colour as the level's colours have it. One that takes the light's is shown white. */
export function namedColor(name: string, colors: LevelColors): string {
	const named: Record<string, string> = {
		left: colors.environmentLeft,
		right: colors.environmentRight,
		white: colors.environmentWhite,
		leftBoost: colors.boostLeft,
		rightBoost: colors.boostRight,
		light: colors.environmentWhite
	};
	return named[name] || name;
}

/** A cue from its beat until all copies have done what it says. It fades where it leads to the dark. */
function cueItem(
	cue: Cue | StageCue,
	place: { lane: number; endBeat: number; color: string },
	paths: ElementShow['paths']
): Item {
	const { lane, endBeat, color } = place;
	const result: Item = { ...item(cue, 'light', lane, color), endBeat, style: 'flash' };
	if (cue.brightness !== undefined && lastNumber(cue.brightness, paths) === 0) {
		result.style = 'fade';
	}
	return result;
}

function cueColor({ color }: Cue, colors: LevelColors, paths: ElementShow['paths']): string {
	if (color === undefined) {
		return valueColor;
	}
	const [first] = [lastColor(color, paths)].flat();
	return namedColor(first, colors);
}

function laneName(thing: Thing): string {
	if (isGroup(thing)) {
		return 'Group';
	}
	return kindName(thing.kind);
}

/** One lane for the stage and one for each of the things. Short cues lie on top of long ones. */
export function cueModel(things: Thing[], show: ElementShow, colors: LevelColors): TimelineModel {
	const { stage, paths } = show;
	const stageItems = stage.map((cue) => {
		const endBeat = cue.beat + runningBeats(cue, paths);
		return cueItem(cue, { lane: 0, endBeat, color: stageColor }, paths);
	});
	const thingItems = things.flatMap((thing, index) =>
		(thing.cues || []).map((cue) => {
			const color = cueColor(cue, colors, paths);
			return cueItem(cue, { lane: index + 1, endBeat: endOf(cue, thing, show), color }, paths);
		})
	);
	const items = [...stageItems, ...thingItems].sort(
		(first, second) => second.endBeat - second.beat - (first.endBeat - first.beat)
	);
	return { labels: ['Stage', ...things.map(laneName)], items };
}

export function lightModel(beatmap: Beatmap, tracks: Track[], colors: LevelColors): TimelineModel {
	const events = trackEvents(beatmap, tracks);
	const items = tracks.flatMap((track, lane) =>
		events[lane].map((object) => trackItem(track, object, lane, colors))
	);
	return { labels: tracks.map((track) => track.name), items };
}
