/**
 * Colours of single notes and walls, for the mod Chroma. It reads them from an object's custom data as a list of
 * red, green, blue and, if given, alpha. Without the mod, the game shows the usual colours.
 */
import { isObject, type JsonObject } from './json';
import type { Beatmap, Color, LevelObject } from './model';

export const colorModName = 'Chroma';

export function ownColorOf({ unknown }: LevelObject): Color | undefined {
	const data = unknown?.customData;
	if (!isObject(data) || !Array.isArray(data.color)) {
		return undefined;
	}
	const [r, g, b, a = 1] = data.color as unknown[];
	if (![r, g, b, a].every((part) => Number.isFinite(part))) {
		return undefined;
	}
	return { r, g, b, a } as Color;
}

/** Undefined takes the colour away. */
export function withOwnColor<Item extends LevelObject>(item: Item, color?: Color): Item {
	const { customData, ...unknown }: JsonObject = { ...item.unknown };
	const data: JsonObject = { ...(customData as JsonObject | undefined) };
	delete data.color;
	if (color !== undefined) {
		data.color = [color.r, color.g, color.b, color.a];
	}
	if (Object.keys(data).length > 0) {
		unknown.customData = data;
	}
	const colored = { ...item, unknown };
	if (Object.keys(unknown).length === 0) {
		delete (colored as LevelObject).unknown;
	}
	return colored;
}

/** The mods that a difficulty looks better with. Chroma colours nothing in one that does not name it. */
export function suggestionsOf(given: unknown, { notes, walls }: Beatmap): string[] {
	let names: string[] = [];
	if (Array.isArray(given)) {
		names = given.filter((name) => typeof name === 'string');
	}
	const isColored = [...notes, ...walls].some((item) => ownColorOf(item) !== undefined);
	if (isColored && !names.includes(colorModName)) {
		return [...names, colorModName];
	}
	return names;
}
