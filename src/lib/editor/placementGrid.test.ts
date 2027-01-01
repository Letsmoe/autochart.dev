import { describe, expect, it } from 'vitest';
import {
	emptyBeatmap,
	extendedCount,
	TempoMap,
	type Beatmap,
	type Note
} from '#lib/level/index.ts';
import { withoutExtended } from './extendedObjects';
import { directSelected, turned } from './flow';
import { mirror, move, moveToColumn } from './operations';
import {
	cellsOf,
	cellsWith,
	checkedGrid,
	usualGrid,
	wallBetween,
	type PlacementGrid
} from './placementGrid';
import { playabilityHints } from './playability';
import { columnSpanOf, noteModel } from './timelineModel';

const note: Note = { beat: 4, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 };
const wall = { beat: 4, duration: 1, x: 0, y: 0, width: 1, height: 5 };
const colors = {
	saberLeft: '#ff0000',
	saberRight: '#0000ff',
	obstacle: '#ff3030'
} as Parameters<typeof noteModel>[1];

function beatmapWith(part: Partial<Beatmap>): Beatmap {
	return { ...emptyBeatmap(), ...part };
}

function placesOf(grid: Partial<PlacementGrid>): string[] {
	return cellsOf({ ...usualGrid, ...grid }).map(({ x, y }) => `${x}/${y}`);
}

describe('the placement grid', () => {
	it('is the one of the game unless it is changed', () => {
		expect(placesOf({}).slice(0, 5)).toEqual(['0/2', '1/2', '2/2', '3/2', '0/1']);
	});

	it('lies around the middle with cells of any size', () => {
		expect(placesOf({ columns: 6, rows: 1 })).toEqual(['-1/0', '0/0', '1/0', '2/0', '3/0', '4/0']);
		expect(placesOf({ columns: 3, rows: 2, cellWidth: 0.5, cellHeight: 0.25 })).toEqual([
			...['1/0.25', '1.5/0.25', '2/0.25'],
			...['1/0', '1.5/0', '2/0']
		]);
		expect(placesOf({ columns: 1, rows: 1, offsetX: 0.1, offsetY: 1.5 })).toEqual(['1.6/1.5']);
	});

	it('names each place once where the files cannot tell rows apart', () => {
		const places = placesOf({ rows: 5, cellHeight: 0.25, offsetY: -1 });
		expect(new Set(places).size).toBe(places.length);
	});

	it('has a cell for every object, wherever it is', () => {
		const cells = cellsWith(usualGrid, [note, { ...note, x: 4.5 }]);
		expect(cells).toHaveLength(13);
		expect(cells.at(-1)).toEqual({ x: 4.5, y: 0, columns: 1, rows: 1 });
	});

	it('keeps what somebody types within limits', () => {
		const grid = checkedGrid({ columns: 1000, rows: 2.4, cellWidth: NaN, offsetX: '3' });
		expect(grid).toEqual({ ...usualGrid, columns: 24, rows: 2 });
	});

	it('makes walls that cover the cells they are drawn over', () => {
		expect(wallBetween(usualGrid, { x: 2, y: 1 }, { x: 0, y: 1 })).toEqual({
			...{ x: 0, y: 1, width: 3 }
		});
		const fine = { ...usualGrid, cellWidth: 0.5, cellHeight: 0.5 };
		expect(wallBetween(fine, { x: 1, y: 2 }, { x: 1.5, y: 1 })).toEqual({
			...{ x: 1.25, y: 1.25, width: 1, height: 1.5 }
		});
	});
});

describe('objects beyond the grid of the game', () => {
	it('move freely only in levels for the mod', () => {
		const beatmap = beatmapWith({ notes: [note], walls: [wall] });
		const all = new Set([...beatmap.notes, ...beatmap.walls]);
		const free = move(beatmap, all, 0, -2.3, 3, true).beatmap;
		expect(free.notes[0]).toMatchObject({ x: -1.3, y: 3 });
		expect(free.walls[0]).toMatchObject({ x: -2.3, y: 3 });
		const bound = move(beatmap, all, 0, -2, 4).beatmap;
		expect(bound.notes[0]).toMatchObject({ x: 0, y: 2 });
		expect(extendedCount(bound)).toBe(0);
		expect(moveToColumn(free, new Set(free.notes), 3, true).beatmap.notes[0].x).toBe(3);
	});

	it('mirror around the middle', () => {
		const beatmap = beatmapWith({
			notes: [{ ...note, x: -0.7, direction: 1030 }],
			walls: [{ ...wall, x: 0.25, width: 1.5 }]
		});
		const { notes, walls } = mirror(beatmap, new Set([...beatmap.notes, ...beatmap.walls])).beatmap;
		expect(notes[0]).toMatchObject({ x: 3.7, color: 1, direction: 1330 });
		expect(walls[0]).toMatchObject({ x: 2.25, width: 1.5 });
	});

	it('become plain directions when they are turned', () => {
		expect(turned({ ...note, direction: 1030 }, 0)).toEqual({ direction: 6, angleOffset: 15 });
		expect(turned({ ...note, direction: 2045 }, 15)).toEqual({ direction: 8, angleOffset: -30 });
		const beatmap = beatmapWith({ notes: [{ ...note, direction: 1030 }] });
		const edit = directSelected(beatmap, new Set(beatmap.notes), new TempoMap(120, []), 3);
		expect(edit.beatmap.notes[0].direction).toBe(3);
	});

	it('have lanes of their own on the timeline', () => {
		const beatmap = beatmapWith({
			notes: [
				{ ...note, x: -1.5, direction: 1090 },
				{ ...note, x: 50 }
			]
		});
		const span = columnSpanOf(beatmap, []);
		expect(span).toEqual([-2, 11]);
		const { labels, items, firstColumn } = noteModel(beatmap, colors, span);
		expect([labels[0], labels.length, firstColumn]).toEqual(['Column -1', 14, -2]);
		expect(items[0]).toMatchObject({ lane: 0.5, value: 1, angleOffset: -90 });
		expect(items[1].lane).toBe(13);
		expect(columnSpanOf(beatmapWith({ notes: [note] }), [])).toEqual([0, 3]);
	});

	it('get the same hints', () => {
		const tempo = new TempoMap(120, []);
		const messagesOf = (part: Partial<Beatmap>) =>
			playabilityHints(beatmapWith(part), tempo).map(({ message }) => message);
		const alongCut = { ...note, direction: 1045 };
		expect(messagesOf({ notes: [alongCut, { ...alongCut, x: 1.9, y: 0.9 }] })).toEqual([]);
		expect(messagesOf({ notes: [alongCut, { ...alongCut, x: 2, y: -1 }] })).toEqual([
			'Left hand: notes of one moment that one swing cannot reach.'
		]);
		expect(messagesOf({ notes: [{ ...note, x: 4.5 }], walls: [{ ...wall, x: 4.25 }] })).toEqual([
			'A note or bomb is inside a wall.'
		]);
	});

	it('can be fitted to the grid of the game', () => {
		const beatmap = beatmapWith({
			notes: [note, { ...note, x: 6.5, y: 0.6, direction: 1100 }, { ...note, x: 4.35, y: 4 }],
			walls: [{ ...wall, x: 3.5, y: 1.2, width: 2.5, height: 9 }]
		});
		const { extended, edit } = withoutExtended(beatmap);
		expect(extended).toHaveLength(3);
		expect(extendedCount(edit.beatmap)).toBe(0);
		expect(edit.beatmap.notes[0]).toBe(note);
		expect(edit.beatmap.notes[2]).toEqual({ ...note, x: 3, y: 2 });
		expect(edit.beatmap.walls[0]).toMatchObject({ x: 1, y: 1, width: 3, height: 4 });
	});
});
