import { describe, expect, it } from 'vitest';
import { emptyBeatmap, type Arc, type Note, type Wall } from '#lib/level/index.ts';
import { sharedProperties, withProperty, type Property } from './properties';

const note: Note = { beat: 1, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 };
const other: Note = { ...note, beat: 2 };
const wall: Wall = { beat: 1, x: 0, y: 0, width: 1, height: 5, duration: 1 };
const arc: Arc = {
	beat: 1,
	color: 0,
	x: 1,
	y: 0,
	direction: 1,
	headMultiplier: 1,
	tailBeat: 2,
	tailX: 1,
	tailY: 0,
	tailDirection: 1,
	tailMultiplier: 1,
	midAnchor: 0
};
const beatmap = { ...emptyBeatmap(), notes: [note, other], walls: [wall], arcs: [arc] };

function propertyOf(key: string, selection: Set<Note | Wall | Arc>): Property {
	const found = sharedProperties(beatmap, selection).find(({ property }) => property.key === key);
	if (found === undefined) throw new Error(`They do not share ${key}.`);
	return found.property;
}

describe('shared properties of a selection', () => {
	it('offers what all of them have, and no value where they differ', () => {
		const shown = sharedProperties(beatmap, new Set([note, other])).map(
			({ property, value }) => [property.key, value] as const
		);
		expect(shown).toEqual([
			['beat', undefined],
			['x', 2],
			['y', 1],
			['color', 0]
		]);
		const mixed = sharedProperties(beatmap, new Set([note, wall]));
		expect(mixed.map(({ property }) => property.key)).toEqual(['beat', 'x', 'y']);
		expect(sharedProperties(beatmap, new Set())).toEqual([]);
	});

	it('sets a value for all of them, within its bounds', () => {
		const both = new Set([note, other]);
		const edit = withProperty(beatmap, both, propertyOf('x', both), 9);
		expect(edit.beatmap.notes.map(({ x }) => x)).toEqual([3, 3]);
		// Both notes were ends of the arc
		expect(edit.beatmap.arcs[0]).toMatchObject({ x: 3, tailX: 3 });
		expect(edit.selection.size).toBe(2);
	});

	it('shapes an arc', () => {
		const chosen = new Set([arc]);
		const edit = withProperty(beatmap, chosen, propertyOf('headMultiplier', chosen), 2.5);
		expect(edit.beatmap.arcs[0]).toEqual({ ...arc, headMultiplier: 2.5 });
		const later = withProperty(beatmap, chosen, propertyOf('beat', chosen), 3);
		expect(later.beatmap.arcs[0]).toMatchObject({ beat: 3, tailBeat: 4 });
	});
});
