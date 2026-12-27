/** The cases other programs test themselves with still say what this one does. */
import { describe, expect, it } from 'vitest';
import stored from '../../../tests/cases/elements.json';
import { elementCases } from '../../../tests/support/elementCases';
import { LevelError } from '#lib/level/errors.ts';
import { parseShow } from './parse';
import { withShows } from './showFiles';

const tolerance = 0.00001;

/** The first place at which two values differ by more than rounding. */
function differenceOf(stored: unknown, now: unknown, path = ''): string | undefined {
	if (typeof stored === 'number' && typeof now === 'number') {
		if (Math.abs(stored - now) <= tolerance * Math.max(1, Math.abs(now))) {
			return undefined;
		}
		return `${path}: ${stored} is ${now}`;
	}
	if (typeof stored !== 'object' || stored === null) {
		if (Object.is(stored, now)) {
			return undefined;
		}
		return `${path}: ${String(stored)} is ${String(now)}`;
	}
	const [before, after] = [stored, now] as Record<string, unknown>[];
	const names = Object.keys({ ...before, ...after }).filter((name) => after[name] !== undefined);
	return names
		.map((name) => differenceOf(before[name], after[name], `${path}/${name}`))
		.find((difference) => difference !== undefined);
}

const now = elementCases();

describe('the shared test cases', () => {
	it.each(now.shows.map((show, index) => ({ name: show.name, show, before: stored.shows[index] })))(
		'$name',
		({ show, before }) => {
			expect(differenceOf(before, show)).toBeUndefined();
		}
	);

	it.each(now.flashes.map((flash, index) => ({ ...flash, before: stored.flashes[index] })))(
		'$name',
		({ name, show, frames, before }) => {
			expect(differenceOf(before, { name, show, frames })).toBeUndefined();
		}
	);

	it('have the same orders and sizes', () => {
		expect(differenceOf(stored.ranks, now.ranks)).toBeUndefined();
		expect(differenceOf(stored.sizes, now.sizes)).toBeUndefined();
	});

	it.each(stored.refused)('are refused with $name', ({ file }) => {
		expect(() => parseShow(file)).toThrow(LevelError);
	});

	it.each(stored.folders)('a folder: $name', ({ beatmaps, files, showOf }) => {
		const contents = new Map(Object.entries(files).map(([name, file]) => [name, file]));
		const nameOf = (name: string) =>
			[...contents.keys()].find((other) => other.toLowerCase() === name.toLowerCase());
		const folder = {
			nameOf,
			sizeOf: () => 100,
			json: (name: string) => contents.get(name) as Record<string, unknown>
		};
		const read = () =>
			withShows(
				beatmaps.map((fileName) => ({ fileName })),
				folder
			);
		if (showOf === undefined) {
			expect(read).toThrow(LevelError);
			return;
		}
		const shows = read().map(({ elements }) => elements);
		expect(shows[0]).toBe(shows[1]);
		expect(shows.map((show) => show !== undefined)).toEqual(showOf.map((name) => name !== null));
	});
});
