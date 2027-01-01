/** The numbers of the selected objects that all of them have, to set them at once. */
import type { Beatmap, LevelObject } from '#lib/level/index.ts';
import { jumpSpeedLimits } from './adjusting';
import {
	changeSelected,
	listNames,
	listOf,
	setValues,
	shifted,
	type Edit,
	type ListName,
	type Selection
} from './operations';

export interface Property {
	key: string;
	label: string;
	/** As the mapper sees it. */
	min?: number;
	max?: number;
	step?: number;
	/** What the mapper sees is that much higher: columns and rows count from 1. */
	shownAbove?: number;
	/** What the numbers stand for, if they are no amounts. */
	options?: string[];
	lists: ListName[];
}

export interface SharedProperty {
	property: Property;
	/** Undefined where the objects differ. */
	value: number | undefined;
}

const placed: ListName[] = ['notes', 'bombs', 'walls', 'arcs', 'chains'];
/** What `shifted` changes, so that the ends of arcs and chains come along. */
const places = ['beat', 'x', 'y'];

const properties: Property[] = [
	{ key: 'beat', label: 'Beat', min: 0, step: 0.0625, lists: listNames },
	{ key: 'x', label: 'Column', min: 1, max: 4, shownAbove: 1, lists: placed },
	{ key: 'y', label: 'Row', min: 1, max: 5, shownAbove: 1, lists: placed },
	{ key: 'duration', label: 'Beats long', min: 0.05, step: 0.25, lists: ['walls'] },
	{ key: 'width', label: 'Width', min: 1, max: 4, lists: ['walls'] },
	{ key: 'height', label: 'Height', min: 1, max: 5, lists: ['walls'] },
	{
		key: 'color',
		label: 'Hand',
		options: ['Left', 'Right'],
		lists: ['notes', 'arcs', 'chains']
	},
	{
		key: 'headMultiplier',
		label: 'Bend at the start',
		min: 0,
		max: 5,
		step: 0.1,
		lists: ['arcs']
	},
	{ key: 'tailMultiplier', label: 'Bend at the end', min: 0, max: 5, step: 0.1, lists: ['arcs'] },
	{
		key: 'midAnchor',
		label: 'Turn in the middle',
		options: ['Straight', 'Clockwise', 'Counterclockwise'],
		lists: ['arcs']
	},
	{
		key: 'change',
		label: 'Faster by',
		min: jumpSpeedLimits[0],
		max: jumpSpeedLimits[1],
		step: 0.5,
		lists: ['jumpSpeedEvents']
	},
	{
		key: 'easing',
		label: 'Gets there',
		shownAbove: 1,
		options: ['At once', 'Evenly', 'Slowly at first', 'Slowly at the end', 'Slowly at both ends'],
		lists: ['jumpSpeedEvents']
	},
	{
		key: 'usePrevious',
		label: 'Speed',
		options: ['Its own', 'Same as before'],
		lists: ['jumpSpeedEvents']
	},
	{ key: 'slices', label: 'Links', min: 2, max: 30, lists: ['chains'] },
	{ key: 'squish', label: 'Squish', min: 0.1, max: 2, step: 0.05, lists: ['chains'] }
];

/** What only Mapping Extensions allows: any place, and sizes that are no whole cells. */
const freeStep = 0.05;
const freeLimits: Partial<Record<string, Partial<Property>>> = {
	x: { min: undefined, max: undefined, step: freeStep },
	y: { min: undefined, max: undefined, step: freeStep },
	width: { min: freeStep, max: undefined, step: freeStep },
	height: { min: freeStep, max: undefined, step: freeStep }
};

function numberIn(item: LevelObject, key: string): number {
	return (item as unknown as Record<string, number>)[key];
}

/** Without what adding to fractions leaves behind, such as 5.3499999. */
function shownNumber(value: number, { shownAbove = 0 }: Property): number {
	return Number((value + shownAbove).toFixed(6));
}

/** `isFree` for levels that are not bound to the game's grid. */
export function sharedProperties(
	beatmap: Beatmap,
	selection: Selection,
	isFree = false
): SharedProperty[] {
	const chosen = listNames
		.map((name) => ({ name, items: listOf(beatmap, name).filter((item) => selection.has(item)) }))
		.filter(({ items }) => items.length > 0);
	const items = chosen.flatMap((list) => list.items);
	if (items.length === 0) {
		return [];
	}
	return properties
		.filter(({ lists }) => chosen.every(({ name }) => lists.includes(name)))
		.map((property) => {
			if (isFree) {
				return { ...property, ...freeLimits[property.key] };
			}
			return property;
		})
		.map((property) => {
			const values = new Set(items.map((item) => numberIn(item, property.key)));
			if (values.size > 1) {
				return { property, value: undefined };
			}
			return { property, value: shownNumber([...values][0], property) };
		});
}

/** The value as the mapper sees it, which may be out of bounds. */
export function withProperty(
	beatmap: Beatmap,
	selection: Selection,
	property: Property,
	shown: number,
	isFree = false
): Edit {
	const { key, min = -Infinity, max = Infinity, shownAbove = 0 } = property;
	const value = Math.min(max, Math.max(min, shown)) - shownAbove;
	if (!places.includes(key)) {
		return setValues(beatmap, selection, { [key]: value });
	}
	return changeSelected(beatmap, selection, (item, name) => {
		const way = value - numberIn(item, key);
		const [beats, columns, rows] = places.map((place) => {
			if (place === key) {
				return way;
			}
			return 0;
		});
		return shifted(item, name, beats, columns, rows, isFree);
	});
}
