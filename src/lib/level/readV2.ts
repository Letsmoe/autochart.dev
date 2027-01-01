/** Difficulty files of version 2. */
import { isObject, numberOr, objectList, unknownFields, type JsonObject } from './json';
import { wallOfType } from './mappingExtensions';
import { emptyBeatmap, type Beatmap, type Unknown } from './model';
import { isTurnType, turnOfEvent } from './rotationFormats';

// Version 2 has bombs among the notes, and boost, tempo changes and turns among the events.
const bombType = 3;
const boostEventType = 5;
// Its tempo is in `_floatValue`.
const bpmEventType = 100;
// Wall types: 0 is full height, 1 the upper part only, 2 has its own row and height.
const crouchWallType = 1;
const freeWallType = 2;

const knownKeys = [
	'_version',
	'version',
	'_notes',
	'_obstacles',
	'_events',
	'_sliders',
	'_waypoints'
];

/** Fields a version 2 object has beyond the listed ones, under the names version 3 gives them. */
function rest(source: JsonObject, known: string[]): { unknown?: Unknown } {
	const { _customData: customData, ...unknown } = unknownFields(source, known);
	if (isObject(customData) && customData._color !== undefined) {
		const { _color: color, ...others } = customData;
		unknown.customData = { ...others, color };
	} else if (customData !== undefined) {
		unknown.customData = customData;
	}
	if (Object.keys(unknown).length === 0) {
		return {};
	}
	return { unknown };
}

export function readV2(file: JsonObject): Beatmap {
	const beatmap = emptyBeatmap();
	for (const note of objectList(file._notes, '_notes')) {
		addNote(beatmap, note);
	}
	beatmap.walls = objectList(file._obstacles, '_obstacles').map(readWall);
	beatmap.arcs = objectList(file._sliders, '_sliders').map(readArc);
	for (const event of objectList(file._events, '_events')) {
		addEvent(beatmap, event);
	}
	const { _customData: customData, ...unknown } = unknownFields(file, knownKeys);
	beatmap.unknown = unknown;
	if (isObject(customData)) {
		beatmap.unknown.customData = customData;
	}
	return beatmap;
}

function addNote(beatmap: Beatmap, note: JsonObject): void {
	const type = numberOr(note._type, 0);
	const place = {
		beat: numberOr(note._time, 0),
		x: numberOr(note._lineIndex, 0),
		y: numberOr(note._lineLayer, 0)
	};
	const extra = rest(note, ['_time', '_lineIndex', '_lineLayer', '_type', '_cutDirection']);
	if (type === bombType) {
		beatmap.bombs.push({ ...place, ...extra });
		return;
	}
	if (type !== 0 && type !== 1) {
		return;
	}
	beatmap.notes.push({
		...place,
		color: type,
		direction: numberOr(note._cutDirection, 0),
		angleOffset: 0,
		...extra
	});
}

function wallSpan(wall: JsonObject): { y: number; height: number } {
	const type = numberOr(wall._type, 0);
	if (type === crouchWallType) {
		return { y: 2, height: 3 };
	}
	if (type === freeWallType) {
		return { y: numberOr(wall._lineLayer, 0), height: numberOr(wall._height, 5) };
	}
	return wallOfType(type) || { y: 0, height: 5 };
}

function readWall(wall: JsonObject) {
	const known = ['_time', '_type', '_lineIndex', '_lineLayer', '_duration', '_width', '_height'];
	return {
		beat: numberOr(wall._time, 0),
		duration: numberOr(wall._duration, 0),
		x: numberOr(wall._lineIndex, 0),
		width: numberOr(wall._width, 1),
		...wallSpan(wall),
		...rest(wall, known)
	};
}

function readArc(arc: JsonObject) {
	const known = [
		'_colorType',
		'_headTime',
		'_headLineIndex',
		'_headLineLayer',
		'_headControlPointLengthMultiplier',
		'_headCutDirection',
		'_tailTime',
		'_tailLineIndex',
		'_tailLineLayer',
		'_tailControlPointLengthMultiplier',
		'_tailCutDirection',
		'_sliderMidAnchorMode'
	];
	return {
		beat: numberOr(arc._headTime, 0),
		color: numberOr(arc._colorType, 0),
		x: numberOr(arc._headLineIndex, 0),
		y: numberOr(arc._headLineLayer, 0),
		direction: numberOr(arc._headCutDirection, 0),
		headMultiplier: numberOr(arc._headControlPointLengthMultiplier, 1),
		tailBeat: numberOr(arc._tailTime, 0),
		tailX: numberOr(arc._tailLineIndex, 0),
		tailY: numberOr(arc._tailLineLayer, 0),
		tailDirection: numberOr(arc._tailCutDirection, 0),
		tailMultiplier: numberOr(arc._tailControlPointLengthMultiplier, 1),
		midAnchor: numberOr(arc._sliderMidAnchorMode, 0),
		...rest(arc, known)
	};
}

function addEvent(beatmap: Beatmap, event: JsonObject): void {
	const beat = numberOr(event._time, 0);
	const type = numberOr(event._type, 0);
	const value = numberOr(event._value, 0);
	const floatValue = numberOr(event._floatValue, 1);
	if (type === boostEventType) {
		beatmap.boostEvents.push({ beat, on: value === 1 });
		return;
	}
	if (type === bpmEventType) {
		beatmap.bpmEvents.push({ beat, beatsPerMinute: floatValue });
		return;
	}
	const extra = rest(event, ['_time', '_type', '_value', '_floatValue']);
	if (isTurnType(type)) {
		beatmap.rotationEvents.push({ ...turnOfEvent({ beat, type, value }), ...extra });
		return;
	}
	beatmap.basicEvents.push({ beat, type, value, floatValue, ...extra });
}
