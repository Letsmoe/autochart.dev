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
	type Beatmap,
	type ColorBox,
	type EventGroup,
	type LevelObject
} from '#lib/level/index.ts';
import type { LevelColors } from '#lib/preview/colors.ts';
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
	/** Lanes a wall covers, or the lane an arc ends on. */
	lanes: number;
	style: ItemStyle;
	brightness: number;
}

export interface TimelineModel {
	labels: string[];
	items: Item[];
}

const bombColor = '#9aa0b8';
const offColor = '#5b6080';
const valueColor = '#c9b8ff';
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

export function noteModel(beatmap: Beatmap, colors: LevelColors): TimelineModel {
	const saber = [colors.saberLeft, colors.saberRight];
	const wallColor = visibleColor(colors.obstacle);
	const items: Item[] = [
		...beatmap.walls.map((wall) => ({
			...item(wall, 'wall', wall.x, wallColor),
			endBeat: wall.beat + wall.duration,
			lanes: wall.width
		})),
		...beatmap.arcs.map((arc) => ({
			...item(arc, 'arc', arc.x, visibleColor(saber[arc.color])),
			endBeat: arc.tailBeat,
			lanes: arc.tailX
		})),
		...beatmap.chains.map((chain) => ({
			...item(chain, 'chain', chain.x, visibleColor(saber[chain.color])),
			endBeat: chain.tailBeat
		})),
		...beatmap.bombs.map((bomb) => item(bomb, 'bomb', bomb.x, bombColor)),
		...beatmap.notes.map((note) => ({
			...item(note, 'note', note.x, saber[note.color]),
			value: note.direction
		}))
	];
	const labels = Array.from({ length: columnCount }, (_, column) => `Column ${column + 1}`);
	return { labels, items };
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
