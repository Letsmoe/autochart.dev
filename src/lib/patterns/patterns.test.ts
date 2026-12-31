import { describe, expect, it } from 'vitest';
import { playabilityHints } from '#lib/editor/playability.ts';
import { handmadeShare, patternIdsIn, recordGenerated, sourceOf } from '#lib/level/authorship.ts';
import { emptyBeatmap, TempoMap, type Beatmap, type Level, type Note } from '#lib/level/index.ts';
import {
	asBorrowed,
	holdsBorrowed,
	parseContent,
	parseName,
	parseTags,
	patternLimits
} from '#lib/shared/patterns.ts';
import { contentOf, insertPattern } from './clipping';
import { starterPatterns } from './starters';

const noteAt = (beat: number, changes: Partial<Note> = {}): Note => ({
	beat,
	x: 0,
	y: 0,
	color: 0,
	direction: 2,
	angleOffset: 0,
	...changes
});

function beatmapWith(changes: Partial<Beatmap>): Beatmap {
	return { ...emptyBeatmap(), ...changes };
}

const source = beatmapWith({
	notes: [noteAt(8), noteAt(8.5, { x: 3, color: 1, direction: 3 }), noteAt(20)],
	walls: [{ beat: 8.25, duration: 1, x: 0, y: 0, width: 1, height: 5 }],
	arcs: [
		{
			beat: 8,
			color: 0,
			x: 0,
			y: 0,
			direction: 2,
			headMultiplier: 1,
			tailBeat: 9,
			tailX: 1,
			tailY: 2,
			tailDirection: 0,
			tailMultiplier: 1,
			midAnchor: 0
		}
	]
});
const selection = new Set([...source.notes.slice(0, 2), ...source.walls, ...source.arcs]);

describe('a pattern from a selection', () => {
	const content = contentOf(source, 120, selection)!;

	it('counts its beats from the first object', () => {
		expect(content.notes.map((note) => note.beat)).toEqual([0, 0.5]);
		expect(content.walls[0].beat).toBe(0.25);
		expect(content.arcs[0].tailBeat).toBe(1);
	});

	it('passes the checks of the server unchanged', () => {
		expect(parseContent(content)).toEqual(content);
	});

	it('is nothing without objects', () => {
		expect(contentOf(source, 120, new Set())).toBeUndefined();
	});

	it('lands on the chosen beat', () => {
		const edit = insertPattern(emptyBeatmap(), 120, content, 4);
		expect(edit.beatmap.notes.map((note) => note.beat)).toEqual([4, 4.5]);
		expect(edit.beatmap.arcs[0].tailBeat).toBe(5);
		expect(edit.selection.size).toBe(4);
	});

	it('can be mirrored', () => {
		const { beatmap } = insertPattern(emptyBeatmap(), 120, content, 0, { mirrored: true });
		expect(beatmap.notes[0]).toMatchObject({ x: 3, color: 1, direction: 3 });
		expect(beatmap.walls[0].x).toBe(3);
		expect(beatmap.arcs[0]).toMatchObject({ x: 3, tailX: 2, color: 1 });
	});
});

describe('the label after inserting a pattern', () => {
	const notes = Array.from({ length: 50 }, (_, beat) => noteAt(beat, { x: 1 }));
	const generated = recordGenerated({
		info: { beatsPerMinute: 120, unknown: {} },
		difficulties: [{ beatmap: beatmapWith({ notes }) }]
	} as unknown as Parameters<typeof recordGenerated>[0]);

	function shareAfter(beatmap: Beatmap): number {
		const [difficulty] = generated.difficulties;
		return handmadeShare({ ...generated, difficulties: [{ ...difficulty, beatmap }] });
	}

	const own = contentOf(source, 120, selection)!;
	const target = generated.difficulties[0].beatmap;

	it('counts an own pattern as made by hand', () => {
		expect(shareAfter(insertPattern(target, 120, own, 100).beatmap)).toBeGreaterThan(0);
	});

	it('counts starter patterns as not made by hand, mirrored too', () => {
		for (const { content } of starterPatterns) {
			expect(shareAfter(insertPattern(target, 120, content, 100, { mirrored: true }).beatmap)).toBe(
				0
			);
		}
	});

	it("does not count somebody else's pattern", () => {
		expect(shareAfter(insertPattern(target, 120, asBorrowed(own), 100).beatmap)).toBe(0);
	});

	it('keeps a pattern of generated notes generated when it is saved from the level', () => {
		const taken = contentOf(target, 120, new Set(target.notes.slice(0, 3)))!;
		expect(taken.notes.every((note) => note.source === 'generated')).toBe(true);
		const elsewhere = insertPattern(emptyBeatmap(), 120, taken, 0).beatmap;
		expect(sourceOf(elsewhere, 120, { notes: [elsewhere.notes[0]] })).toBe('generated');
	});

	it("keeps somebody else's notes somebody else's when they are saved again", () => {
		const { beatmap } = insertPattern(emptyBeatmap(), 120, asBorrowed(own), 0);
		const again = contentOf(beatmap, 120, new Set(beatmap.notes))!;
		expect(holdsBorrowed(again)).toBe(true);
	});
});

describe('the shared patterns in a level', () => {
	const sharedId = 'abcdefgh12345678';
	const content = asBorrowed(contentOf(source, 120, selection)!);

	function idsAfter(change: (beatmap: Beatmap) => Beatmap): string[] {
		const { beatmap } = insertPattern(emptyBeatmap(), 120, content, 4, {
			mirrored: true,
			sharedId
		});
		const level = { info: { beatsPerMinute: 120 }, difficulties: [{ beatmap: change(beatmap) }] };
		return patternIdsIn(level as Level);
	}

	it('are known by their ids', () => {
		expect(idsAfter((beatmap) => beatmap)).toEqual([sharedId]);
	});

	it('count until most of their objects are gone', () => {
		expect(idsAfter((beatmap) => ({ ...beatmap, walls: [] }))).toEqual([sharedId]);
		expect(idsAfter((beatmap) => ({ ...beatmap, notes: [] }))).toEqual([]);
	});
});

describe('the starter patterns', () => {
	const tempo = new TempoMap(180, []);

	it.each(starterPatterns)('$name can be played at a quick tempo', ({ content }) => {
		const once = insertPattern(emptyBeatmap(), 180, content, 8).beatmap;
		expect(playabilityHints(once, tempo)).toEqual([]);
		const mirrored = insertPattern(emptyBeatmap(), 180, content, 8, { mirrored: true }).beatmap;
		expect(playabilityHints(mirrored, tempo)).toEqual([]);
		expect(parseContent(content)).toEqual(content);
	});
});

describe('what a pattern may hold', () => {
	const empty = { notes: [], bombs: [], walls: [], arcs: [], chains: [] };

	it('refuses nothing, too much and nonsense', () => {
		expect(() => parseContent(empty)).toThrow('needs notes');
		const many = Array.from({ length: patternLimits.objects + 1 }, () => noteAt(0));
		expect(() => parseContent({ ...empty, notes: many })).toThrow('up to 200');
		expect(() => parseContent({ ...empty, notes: [noteAt(0, { x: 9 })] })).toThrow();
		expect(() => parseContent({ ...empty, notes: [noteAt(Number.NaN)] })).toThrow();
		expect(() => parseContent(null)).toThrow();
	});

	it('drops fields it does not know', () => {
		const content = parseContent({ ...empty, notes: [{ ...noteAt(0), unknown: { a: 1 } }] });
		expect(content.notes).toEqual([noteAt(0)]);
	});

	it('limits names and tags', () => {
		expect(parseName('  My   stream ')).toBe('My stream');
		expect(() => parseName(' ')).toThrow();
		expect(parseTags([' Stream', 'stream', ''])).toEqual(['stream']);
		expect(() => parseTags(['a', 'b', 'c', 'd'])).toThrow('Up to 3 tags');
	});
});
