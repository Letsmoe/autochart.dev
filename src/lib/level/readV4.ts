/**
 * Difficulty files of version 4. They keep each object's place and its data apart; here both are joined back
 * under the names of version 3 and read as such.
 */
import { isObject, numberOr, objectList, unknownFields, type JsonObject } from './json';
import type { Beatmap } from './model';
import { readV3 } from './readV3';
import { turnsKey, turnsOfV4 } from './rotationFormats';

const beatmapKeys = [
	'version',
	'colorNotes',
	'colorNotesData',
	'bombNotes',
	'bombNotesData',
	'obstacles',
	'obstaclesData',
	'chains',
	'chainsData',
	'arcs',
	'arcsData',
	'spawnRotations',
	'spawnRotationsData'
];

const lightshowKeys = [
	'version',
	'basicEvents',
	'basicEventsData',
	'colorBoostEvents',
	'colorBoostEventsData',
	'eventBoxGroups',
	'indexFilters',
	'lightColorEventBoxes',
	'lightColorEvents',
	'lightRotationEventBoxes',
	'lightRotationEvents',
	'lightTranslationEventBoxes',
	'lightTranslationEvents',
	'fxEventBoxes',
	'floatFxEvents'
];

const colorGroupType = 1;
const rotationGroupType = 2;
const translationGroupType = 3;
const effectGroupType = 4;

type Lookup = (index: unknown) => JsonObject;

function lookup(file: JsonObject, key: string): Lookup {
	const entries = objectList(file[key], key);
	return (index) => {
		const entry = entries[numberOr(index, 0)];
		if (entry === undefined) {
			return {};
		}
		return entry;
	};
}

function noteList(file: JsonObject): JsonObject[] {
	const data = lookup(file, 'colorNotesData');
	return objectList(file.colorNotes, 'colorNotes').map((note) => ({ ...data(note.i), b: note.b }));
}

function bombList(file: JsonObject): JsonObject[] {
	const data = lookup(file, 'bombNotesData');
	return objectList(file.bombNotes, 'bombNotes').map((bomb) => ({ ...data(bomb.i), b: bomb.b }));
}

function wallList(file: JsonObject): JsonObject[] {
	const data = lookup(file, 'obstaclesData');
	return objectList(file.obstacles, 'obstacles').map((wall) => ({ ...data(wall.i), b: wall.b }));
}

/**
 * `hi` and `ti` point at the head's and tail's note data, `ai` at the arc's own: the control point multipliers
 * `m` and `tm` and the mid anchor `a`. An index that is left out means 0.
 */
function arcList(file: JsonObject): JsonObject[] {
	const notes = lookup(file, 'colorNotesData');
	const data = lookup(file, 'arcsData');
	return objectList(file.arcs, 'arcs').map((arc) => {
		const head = notes(arc.hi);
		const tail = notes(arc.ti);
		const shape = data(arc.ai);
		return {
			...unknownFields(shape, ['m', 'tm', 'a']),
			b: arc.hb,
			c: head.c,
			x: head.x,
			y: head.y,
			d: head.d,
			mu: shape.m,
			tb: arc.tb,
			tx: tail.x,
			ty: tail.y,
			tc: tail.d,
			tmu: shape.tm,
			m: shape.a
		};
	});
}

function chainList(file: JsonObject): JsonObject[] {
	const notes = lookup(file, 'colorNotesData');
	const data = lookup(file, 'chainsData');
	return objectList(file.chains, 'chains').map((chain) => {
		const head = notes(chain.i);
		const shape = data(chain.ci);
		return {
			...unknownFields(shape, ['tx', 'ty', 'c', 's']),
			b: chain.hb,
			c: head.c,
			x: head.x,
			y: head.y,
			d: head.d,
			tb: chain.tb,
			tx: shape.tx,
			ty: shape.ty,
			sc: shape.c,
			s: shape.s
		};
	});
}

/** Version 4 has no transition type: `p` keeps the previous colour, an easing `e` of -1 or none switches. */
function transitionOf(event: JsonObject): number {
	if (numberOr(event.p, 0) === 1) {
		return 2;
	}
	if (numberOr(event.e, -1) === -1) {
		return 0;
	}
	return 1;
}

interface Tables {
	filters: Lookup;
	colorBoxes: Lookup;
	colorEvents: Lookup;
	rotationBoxes: Lookup;
	rotationEvents: Lookup;
	translationBoxes: Lookup;
	translationEvents: Lookup;
}

function steps(box: JsonObject, event: (data: unknown) => JsonObject): JsonObject[] {
	return objectList(box.l, 'eventBoxGroups').map((step) => ({ ...event(step.i), b: step.b }));
}

/** In version 4, `b` of a colour event is its brightness and `s` of a colour box its value spread. */
function colorBox(box: JsonObject, tables: Tables): JsonObject {
	const data = tables.colorBoxes(box.e);
	const events = steps(box, (index) => {
		const event = tables.colorEvents(index);
		return {
			i: transitionOf(event),
			c: event.c,
			s: event.b,
			f: event.f,
			sb: event.sb,
			sf: event.sf
		};
	});
	const { w, d, t, b, e: easing, s: valueDistribution } = data;
	return { w, d, t, b, i: easing, r: valueDistribution, f: tables.filters(box.f), e: events };
}

function turnBox(box: JsonObject, tables: Tables): JsonObject {
	const { e: easing, f: flip, ...data } = tables.rotationBoxes(box.e);
	const events = steps(box, (index) => {
		const { d: direction, ...event } = tables.rotationEvents(index);
		return { ...event, o: direction };
	});
	return { ...data, i: easing, r: flip, f: tables.filters(box.f), l: events };
}

function moveBox(box: JsonObject, tables: Tables): JsonObject {
	const { e: easing, f: flip, ...data } = tables.translationBoxes(box.e);
	const events = steps(box, (index) => tables.translationEvents(index));
	return { ...data, i: easing, r: flip, f: tables.filters(box.f), l: events };
}

function groupsOfType(
	file: JsonObject,
	type: number,
	box: (box: JsonObject) => JsonObject
): JsonObject[] {
	return objectList(file.eventBoxGroups, 'eventBoxGroups')
		.filter((group) => group.t === type)
		.map((group) => ({
			...unknownFields(group, ['t']),
			b: group.b,
			g: group.g,
			e: objectList(group.e, 'eventBoxGroups').map(box)
		}));
}

/** Version 3 numbers the steps of all effect boxes in one list. The editor does not touch them. */
function effectsAsV3(file: JsonObject, filters: Lookup): JsonObject {
	const boxes = lookup(file, 'fxEventBoxes');
	const events = lookup(file, 'floatFxEvents');
	const collected: JsonObject[] = [];
	const groups = groupsOfType(file, effectGroupType, (box) => {
		const { e: easing, ...data } = boxes(box.e);
		const numbers = steps(box, (index) => {
			const { e: stepEasing, ...event } = events(index);
			return { ...event, i: stepEasing };
		}).map((step) => collected.push(step) - 1);
		return { ...data, i: easing, f: filters(box.f), l: numbers };
	});
	if (groups.length === 0) {
		return {};
	}
	return { fxEventBoxGroups: groups, _fxEventsCollection: { _fl: collected, _il: [] } };
}

function lightsAsV3(file: JsonObject): JsonObject {
	const events = lookup(file, 'basicEventsData');
	const boosts = lookup(file, 'colorBoostEventsData');
	const tables: Tables = {
		filters: lookup(file, 'indexFilters'),
		colorBoxes: lookup(file, 'lightColorEventBoxes'),
		colorEvents: lookup(file, 'lightColorEvents'),
		rotationBoxes: lookup(file, 'lightRotationEventBoxes'),
		rotationEvents: lookup(file, 'lightRotationEvents'),
		translationBoxes: lookup(file, 'lightTranslationEventBoxes'),
		translationEvents: lookup(file, 'lightTranslationEvents')
	};
	return {
		...effectsAsV3(file, tables.filters),
		basicBeatmapEvents: objectList(file.basicEvents, 'basicEvents').map((event) => {
			const { t: type, ...data } = events(event.i);
			return { ...data, b: event.b, et: type };
		}),
		colorBoostBeatmapEvents: objectList(file.colorBoostEvents, 'colorBoostEvents').map((event) => ({
			b: event.b,
			o: boosts(event.i).b
		})),
		lightColorEventBoxGroups: groupsOfType(file, colorGroupType, (box) => colorBox(box, tables)),
		lightRotationEventBoxGroups: groupsOfType(file, rotationGroupType, (box) =>
			turnBox(box, tables)
		),
		lightTranslationEventBoxGroups: groupsOfType(file, translationGroupType, (box) =>
			moveBox(box, tables)
		)
	};
}

function otherCustomData({ customData }: JsonObject): JsonObject {
	if (!isObject(customData)) {
		return {};
	}
	return { customData: unknownFields(customData, [turnsKey]) };
}

export function readV4(beatmapFile: JsonObject, lightshowFile: JsonObject): Beatmap {
	return readV3({
		...unknownFields(lightshowFile, lightshowKeys),
		...unknownFields(beatmapFile, beatmapKeys),
		...otherCustomData(beatmapFile),
		...lightsAsV3(lightshowFile),
		colorNotes: noteList(beatmapFile),
		bombNotes: bombList(beatmapFile),
		obstacles: wallList(beatmapFile),
		sliders: arcList(beatmapFile),
		burstSliders: chainList(beatmapFile),
		rotationEvents: turnsOfV4(beatmapFile)
	});
}
