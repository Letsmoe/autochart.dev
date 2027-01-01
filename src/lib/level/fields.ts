/** The correspondence between the model's fields and the short keys of the level files. */
import { isObject, numberOr, unknownFields, type JsonObject } from './json';
import type { Unknown } from './model';

/** [name in the model, key in the file, value if missing] */
export type Field = readonly [string, string, number];

/** Keys that are not listed end up in `unknown`, which `encodeFields` writes back. */
export function decodeFields<Item>(source: JsonObject, fields: readonly Field[]): Item {
	const item: Record<string, unknown> = {};
	for (const [name, key, fallback] of fields) {
		item[name] = numberOr(source[key], fallback);
	}
	const unknown = unknownFields(
		source,
		fields.map(([, key]) => key)
	);
	if (Object.keys(unknown).length > 0) {
		item.unknown = unknown;
	}
	return item as Item;
}

export function encodeFields(item: object, fields: readonly Field[]): JsonObject {
	const values = item as Record<string, unknown> & { unknown?: Unknown };
	const known = fields.map(([name, key]) => [key, values[name]]);
	if (!isObject(values.unknown)) {
		return Object.fromEntries(known) as JsonObject;
	}
	return { ...values.unknown, ...(Object.fromEntries(known) as JsonObject) };
}

export const noteFields: readonly Field[] = [
	['beat', 'b', 0],
	['x', 'x', 0],
	['y', 'y', 0],
	['color', 'c', 0],
	['direction', 'd', 0],
	['angleOffset', 'a', 0]
];

export const bombFields: readonly Field[] = [
	['beat', 'b', 0],
	['x', 'x', 0],
	['y', 'y', 0]
];

export const wallFields: readonly Field[] = [
	['beat', 'b', 0],
	['duration', 'd', 0],
	['x', 'x', 0],
	['y', 'y', 0],
	['width', 'w', 1],
	['height', 'h', 5]
];

export const arcFields: readonly Field[] = [
	['beat', 'b', 0],
	['color', 'c', 0],
	['x', 'x', 0],
	['y', 'y', 0],
	['direction', 'd', 0],
	['headMultiplier', 'mu', 1],
	['tailBeat', 'tb', 0],
	['tailX', 'tx', 0],
	['tailY', 'ty', 0],
	['tailDirection', 'tc', 0],
	['tailMultiplier', 'tmu', 1],
	['midAnchor', 'm', 0]
];

export const chainFields: readonly Field[] = [
	['beat', 'b', 0],
	['color', 'c', 0],
	['x', 'x', 0],
	['y', 'y', 0],
	['direction', 'd', 0],
	['tailBeat', 'tb', 0],
	['tailX', 'tx', 0],
	['tailY', 'ty', 0],
	['slices', 'sc', 3],
	['squish', 's', 1]
];

export const bpmFields: readonly Field[] = [
	['beat', 'b', 0],
	['beatsPerMinute', 'm', 120]
];

export const jumpSpeedFields: readonly Field[] = [
	['beat', 'b', 0],
	['change', 'd', 0],
	['easing', 'e', 0],
	['usePrevious', 'p', 0]
];

export const basicEventFields: readonly Field[] = [
	['beat', 'b', 0],
	['type', 'et', 0],
	['value', 'i', 0],
	['floatValue', 'f', 1]
];

export const rotationEventFields: readonly Field[] = [
	['beat', 'b', 0],
	['late', 'e', 0],
	['degrees', 'r', 0]
];

export const filterFields: readonly Field[] = [
	['type', 'f', 1],
	['param0', 'p', 1],
	['param1', 't', 0],
	['reversed', 'r', 0],
	['chunks', 'c', 0],
	['randomType', 'n', 0],
	['seed', 's', 0],
	['limit', 'l', 0],
	['limitAffects', 'd', 0]
];

export const colorStepFields: readonly Field[] = [
	['beat', 'b', 0],
	['transition', 'i', 0],
	['color', 'c', 0],
	['brightness', 's', 1],
	['strobeFrequency', 'f', 0],
	['strobeBrightness', 'sb', 0],
	['strobeFade', 'sf', 0]
];

export const rotationStepFields: readonly Field[] = [
	['beat', 'b', 0],
	['usePrevious', 'p', 0],
	['easing', 'e', 0],
	['loops', 'l', 0],
	['degrees', 'r', 0],
	['direction', 'o', 0]
];

export const translationStepFields: readonly Field[] = [
	['beat', 'b', 0],
	['usePrevious', 'p', 0],
	['easing', 'e', 0],
	['distance', 't', 0]
];

// The format keeps a colour box's value spread under `r`, a rotation or translation box's under `s`.
export const colorBoxFields: readonly Field[] = [
	['beatDistribution', 'w', 0],
	['beatDistributionType', 'd', 1],
	['valueDistribution', 'r', 0],
	['valueDistributionType', 't', 1],
	['affectsFirst', 'b', 0],
	['easing', 'i', 0]
];

/** Translation boxes have the same keys. */
export const rotationBoxFields: readonly Field[] = [
	['beatDistribution', 'w', 0],
	['beatDistributionType', 'd', 1],
	['valueDistribution', 's', 0],
	['valueDistributionType', 't', 1],
	['affectsFirst', 'b', 0],
	['easing', 'i', 0],
	['axis', 'a', 0],
	['flip', 'r', 0]
];
