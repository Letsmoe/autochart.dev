/**
 * Difficulty files of version 4.1.0 and their lights. Only they can change the note jump speed in mid-song.
 * Each object's place and its data are kept apart, and objects with the same data share it.
 */
import * as fields from './fields';
import { isObject, numberOr, objectList, unknownFields, type JsonObject } from './json';
import { laneRotations } from './laneRotations';
import type {
	Arc,
	Beatmap,
	Chain,
	ColorBox,
	ColorStep,
	EventBox,
	EventGroup,
	LevelObject,
	RotationBox,
	TranslationBox
} from './model';
import { turnsKey } from './rotationFormats';

const groupTypes = { color: 1, rotation: 2, translation: 3, effect: 4 };
/** Keys of version 3 that hold lights. Whatever else was kept from a file belongs to the notes. */
const lightKeys = [
	'waypoints',
	'waypointsData',
	'basicEventTypesWithKeywords',
	'useNormalEventsAsCompatibleEvents',
	'fxEventBoxGroups',
	'_fxEventsCollection',
	'fxEventBoxes',
	'floatFxEvents'
];

/** Data that objects point at by its number. */
class Table {
	readonly rows: JsonObject[] = [];
	private readonly numbers = new Map<string, number>();

	numberOf(row: JsonObject): number {
		const text = JSON.stringify(row);
		const known = this.numbers.get(text);
		if (known !== undefined) {
			return known;
		}
		this.numbers.set(text, this.rows.length);
		return this.rows.push(row) - 1;
	}
}

function inBeatOrder<Item extends { beat: number }>(items: Item[]): Item[] {
	return [...items].sort((first, second) => first.beat - second.beat);
}

/** Each item's beat, and the rest of it in the table. */
function split(items: LevelObject[], known: readonly fields.Field[], table: Table): JsonObject[] {
	return inBeatOrder(items).map((item) => {
		const { b, ...data } = fields.encodeFields(item, known);
		return { b, i: table.numberOf(data) };
	});
}

/** In whole degrees, the side from which something at a beat comes. */
type RotationAt = (beat: number) => number;

/** Version 4.1 has no turns of the player: each object knows its side. */
function withSides(items: JsonObject[], rotationAt: RotationAt): JsonObject[] {
	return items.map((item) => ({ ...item, r: rotationAt(numberOr(item.b, 0)) }));
}

function headData({ x, y, color, direction }: Arc | Chain): JsonObject {
	return { x, y, c: color, d: direction, a: 0 };
}

function arcJson(arc: Arc, notes: Table, shapes: Table, rotationAt: RotationAt): JsonObject {
	const tail = { x: arc.tailX, y: arc.tailY, c: arc.color, d: arc.tailDirection, a: 0 };
	const { headMultiplier: m, tailMultiplier: tm, midAnchor: a } = arc;
	return {
		hb: arc.beat,
		tb: arc.tailBeat,
		hr: rotationAt(arc.beat),
		tr: rotationAt(arc.tailBeat),
		hi: notes.numberOf(headData(arc)),
		ti: notes.numberOf(tail),
		ai: shapes.numberOf({ ...arc.unknown, m, tm, a })
	};
}

function chainJson(chain: Chain, notes: Table, shapes: Table, rotationAt: RotationAt): JsonObject {
	const { tailX: tx, tailY: ty, slices: c, squish: s } = chain;
	return {
		hb: chain.beat,
		tb: chain.tailBeat,
		hr: rotationAt(chain.beat),
		tr: rotationAt(chain.tailBeat),
		i: notes.numberOf(headData(chain)),
		ci: shapes.numberOf({ ...chain.unknown, tx, ty, c, s })
	};
}

/** The turns themselves, so that this site finds those again after which nothing comes yet. */
function customDataWithTurns({ unknown, rotationEvents }: Beatmap): JsonObject {
	if (rotationEvents.length === 0) {
		return {};
	}
	const turns = inBeatOrder(rotationEvents).map((event) =>
		fields.encodeFields(event, fields.rotationEventFields)
	);
	return { customData: { ...(unknown.customData as JsonObject), [turnsKey]: turns } };
}

export function writeV4(beatmap: Beatmap): JsonObject {
	const [notes, bombs, walls] = [new Table(), new Table(), new Table()];
	const [arcs, chains, speeds] = [new Table(), new Table(), new Table()];
	const rotations = laneRotations(beatmap.rotationEvents);
	const rotationAt = (beat: number) => Math.round(rotations(beat));
	return {
		...unknownFields(beatmap.unknown, lightKeys),
		...customDataWithTurns(beatmap),
		version: '4.1.0',
		colorNotes: withSides(split(beatmap.notes, fields.noteFields, notes), rotationAt),
		bombNotes: withSides(split(beatmap.bombs, fields.bombFields, bombs), rotationAt),
		obstacles: withSides(split(beatmap.walls, fields.wallFields, walls), rotationAt),
		arcs: inBeatOrder(beatmap.arcs).map((arc) => arcJson(arc, notes, arcs, rotationAt)),
		chains: inBeatOrder(beatmap.chains).map((chain) => chainJson(chain, notes, chains, rotationAt)),
		njsEvents: split(beatmap.jumpSpeedEvents, fields.jumpSpeedFields, speeds),
		colorNotesData: notes.rows,
		bombNotesData: bombs.rows,
		obstaclesData: walls.rows,
		arcsData: arcs.rows,
		chainsData: chains.rows,
		njsEventData: speeds.rows
	};
}

/** Version 4 has no transition type, see `readV4.ts`. */
function colorStepJson(step: ColorStep): JsonObject {
	const {
		b: beat,
		i: transition,
		s: brightness,
		...data
	} = fields.encodeFields(step, fields.colorStepFields);
	let easing = -1;
	if (transition === 1) {
		easing = 0;
	}
	return { ...data, beat, p: Number(transition === 2), e: easing, b: brightness };
}

/** The boxes and steps of one kind of light group. */
class GroupTables {
	readonly boxes = new Table();
	readonly steps = new Table();

	constructor(
		private readonly type: number,
		private readonly filters: Table
	) {}

	groups<Box extends EventBox<object>>(
		groups: EventGroup<Box>[],
		boxData: (box: Box) => JsonObject,
		stepData: (step: Box['steps'][number]) => JsonObject
	): JsonObject[] {
		return groups.map((group) => ({
			...group.unknown,
			t: this.type,
			b: group.beat,
			g: group.group,
			e: group.boxes.map((box) =>
				this.box(
					fields.encodeFields(box.filter, fields.filterFields),
					boxData(box),
					box.steps.map(stepData)
				)
			)
		}));
	}

	/** Steps have their beat under `beat`. */
	box(filter: JsonObject, data: JsonObject, steps: JsonObject[]): JsonObject {
		return {
			f: this.filters.numberOf(filter),
			e: this.boxes.numberOf(data),
			l: steps.map(({ beat, ...step }) => ({ b: beat, i: this.steps.numberOf(step) }))
		};
	}
}

function colorBoxJson(box: ColorBox): JsonObject {
	const { r: s, i: e, ...data } = fields.encodeFields(box, fields.colorBoxFields);
	return { ...data, s, e };
}

function turnBoxJson(box: RotationBox | TranslationBox): JsonObject {
	const { r: f, i: e, ...data } = fields.encodeFields(box, fields.rotationBoxFields);
	return { ...data, f, e };
}

/** Effects of a stage, such as its own moves: the editor leaves them as version 3 has them. */
function effectGroups(unknown: JsonObject, tables: GroupTables): JsonObject[] {
	let collection: JsonObject = {};
	if (isObject(unknown._fxEventsCollection)) {
		collection = unknown._fxEventsCollection;
	}
	const steps = objectList(collection._fl, '_fxEventsCollection').map(({ b, i, ...step }) => ({
		...step,
		beat: numberOr(b, 0),
		e: numberOr(i, 0)
	}));
	return objectList(unknown.fxEventBoxGroups, 'fxEventBoxGroups').map(({ e: boxes, ...group }) => ({
		...group,
		t: groupTypes.effect,
		e: objectList(boxes, 'fxEventBoxGroups').map(({ f, l, i, ...data }) => {
			const numbers = (Array.isArray(l) && (l as number[])) || [];
			const own = numbers.map((number) => steps[number]).filter((step) => step !== undefined);
			return tables.box((isObject(f) && f) || {}, { ...data, e: numberOr(i, 0) }, own);
		})
	}));
}

/** Kept from a file of either version. */
function waypointJson({ waypoints, waypointsData }: JsonObject): JsonObject {
	if (waypointsData !== undefined) {
		return { waypoints, waypointsData };
	}
	const table = new Table();
	const list = objectList(waypoints, 'waypoints').map(({ b, ...data }) => ({
		b,
		i: table.numberOf(data)
	}));
	return { waypoints: list, waypointsData: table.rows };
}

export function writeLightsV4(beatmap: Beatmap): JsonObject {
	const { unknown } = beatmap;
	const [events, boosts, filters] = [new Table(), new Table(), new Table()];
	const color = new GroupTables(groupTypes.color, filters);
	const rotation = new GroupTables(groupTypes.rotation, filters);
	const translation = new GroupTables(groupTypes.translation, filters);
	const effect = new GroupTables(groupTypes.effect, filters);
	const groups = [
		...color.groups(beatmap.colorGroups, colorBoxJson, colorStepJson),
		...rotation.groups(beatmap.rotationGroups, turnBoxJson, (step) => {
			const { b: beat, o: d, ...data } = fields.encodeFields(step, fields.rotationStepFields);
			return { ...data, beat, d };
		}),
		...translation.groups(beatmap.translationGroups, turnBoxJson, (step) => {
			const { b: beat, ...data } = fields.encodeFields(step, fields.translationStepFields);
			return { ...data, beat };
		}),
		...effectGroups(unknown, effect)
	];
	return {
		version: '4.0.0',
		...waypointJson(unknown),
		basicEventTypesWithKeywords: unknown.basicEventTypesWithKeywords || { d: [] },
		useNormalEventsAsCompatibleEvents: unknown.useNormalEventsAsCompatibleEvents ?? true,
		basicEvents: inBeatOrder(beatmap.basicEvents).map((event) => {
			const { b, et: t, ...data } = fields.encodeFields(event, fields.basicEventFields);
			return { b, i: events.numberOf({ ...data, t }) };
		}),
		basicEventsData: events.rows,
		colorBoostEvents: inBeatOrder(beatmap.boostEvents).map(({ beat, on }) => ({
			b: beat,
			i: boosts.numberOf({ b: Number(on) })
		})),
		colorBoostEventsData: boosts.rows,
		eventBoxGroups: groups.sort((first, second) => numberOr(first.b, 0) - numberOr(second.b, 0)),
		indexFilters: filters.rows,
		lightColorEventBoxes: color.boxes.rows,
		lightColorEvents: color.steps.rows,
		lightRotationEventBoxes: rotation.boxes.rows,
		lightRotationEvents: rotation.steps.rows,
		lightTranslationEventBoxes: translation.boxes.rows,
		lightTranslationEvents: translation.steps.rows,
		fxEventBoxes: effect.boxes.rows,
		floatFxEvents: effect.steps.rows
	};
}
