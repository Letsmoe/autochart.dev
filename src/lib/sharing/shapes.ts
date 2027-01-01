/**
 * What a level is made of, as far as several people can change it at the same time. Whatever is a `value` is
 * replaced as a whole; the last one to change it wins.
 */

export interface ValueShape {
	kind: 'value';
}

/** An object whose fields are changed one by one. Fields that are not named here are values. */
export interface FieldsShape {
	kind: 'fields';
	fields: Record<string, Shape>;
	/** Left out while there is nothing in it. */
	isOptional?: boolean;
}

/** A list of objects that are told apart by their ids. */
export interface EntriesShape {
	kind: 'entries';
	entry: FieldsShape;
	/** Sorted by beat; otherwise the order is somebody's choice. */
	isTimed: boolean;
	/** Whether the objects have an `id` of their own, or whoever makes them gives them their mark. */
	ids?: 'own' | 'given';
	isOptional?: boolean;
}

/** A list of plain values, of which each change adds and removes some. `width` entries belong together. */
export interface ValuesShape {
	kind: 'values';
	width: number;
}

export type Shape = ValueShape | FieldsShape | EntriesShape | ValuesShape;

function fields(shapes: Record<string, Shape> = {}, isOptional = false): FieldsShape {
	return { kind: 'fields', fields: shapes, isOptional };
}

function timed(entry = fields(), isOptional = false): EntriesShape {
	return { kind: 'entries', entry, isTimed: true, isOptional };
}

function things(shapes: Record<string, Shape> = {}): EntriesShape {
	const entry = fields({ cues: timed(fields(), true), ...shapes });
	return { kind: 'entries', entry, isTimed: false, ids: 'own' };
}

const beatmap = fields({
	notes: timed(),
	bombs: timed(),
	walls: timed(),
	arcs: timed(),
	chains: timed(),
	basicEvents: timed(),
	boostEvents: timed(),
	rotationEvents: timed(),
	colorGroups: timed(),
	rotationGroups: timed(),
	translationGroups: timed(),
	jumpSpeedEvents: timed(),
	unknown: fields({
		// The record of what the generator wrote, see `authorship.ts`: moments and shapes by turns
		customData: fields({ autoChartGenerated: { kind: 'values', width: 2 } }, true)
	})
});

const difficulty = fields({ unknown: fields({ _customData: fields({}, true) }), beatmap });

const show = fields({
	elements: things(),
	groups: things({ members: { kind: 'values', width: 1 } }),
	paths: fields(),
	stage: timed()
});

export const levelShape = fields({
	info: fields({ unknown: fields({ _customData: fields({}, true) }) }),
	shows: { kind: 'entries', entry: show, isTimed: false, ids: 'given' },
	difficulties: { kind: 'entries', entry: difficulty, isTimed: false }
});
