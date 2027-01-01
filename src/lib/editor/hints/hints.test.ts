import { describe, expect, it } from 'vitest';
import {
	CutDirection,
	emptyBeatmap,
	TempoMap,
	type Beatmap,
	type Chain,
	type Note,
	type Wall
} from '#lib/level/index.ts';
import { playabilityHints } from '../playability';
import type { HintRule } from './hint';
import { hintPicture } from './picture';

/** Two beats a second. */
const tempo = new TempoMap(120);
const facts = { noteJumpSpeed: 16, songSeconds: 120 };
const { up, down, left, right, downLeft, any } = CutDirection;

function red(beat: number, x: number, y: number, direction: number = down): Note {
	return { beat, x, y, color: 0, direction, angleOffset: 0 };
}

function blue(beat: number, x: number, y: number, direction: number = down): Note {
	return { ...red(beat, x, y, direction), color: 1 };
}

function wall(change: Partial<Wall>): Wall {
	return { beat: 8, duration: 2, x: 0, y: 0, width: 1, height: 5, ...change };
}

function chain(change: Partial<Chain>): Chain {
	return {
		beat: 8,
		color: 0,
		x: 1,
		y: 2,
		direction: down,
		tailBeat: 8.25,
		tailX: 1,
		tailY: 0,
		slices: 4,
		squish: 1,
		...change
	};
}

function rulesIn(change: Partial<Beatmap>): HintRule[] {
	const hints = playabilityHints({ ...emptyBeatmap(), ...change }, tempo);
	return hints.map(({ rule }) => rule);
}

describe('hints about one hand', () => {
	it.each<[string, Note[], HintRule[]]>([
		['side by side', [red(8, 1, 0), red(8, 2, 0)], ['oneSwing']],
		['above each other', [red(8, 1, 0), red(8, 1, 1)], []],
		['side by side as dots', [red(8, 1, 0, any), red(8, 2, 0, any)], []],
		['cut in opposite ways at once', [red(8, 1, 0), red(8, 1, 1, up)], ['oneSwing']],
		['a little aslant with a gap', [red(8, 0, 0, right), red(8, 2, 1, right)], []],
		['as a slider', [red(8, 1, 2), red(8.0625, 1, 1, any), red(8.125, 1, 0, any)], []],
		['as a bent slider', [red(8, 1, 1), red(8.0625, 0, 0, downLeft)], []],
		['back and forth at once', [red(8, 1, 0), red(8.125, 1, 1, up)], ['tooFast']],
		['down twice', [red(8, 1, 0), red(8.5, 1, 0)], ['sameSwing']],
		['down twice after a break', [red(8, 1, 0), red(10, 1, 0)], []],
		['back with a dot', [red(8, 1, 0), red(8.5, 1, 0, any), red(9, 1, 0)], []],
		['up again after a dot', [red(8, 1, 0), red(8.5, 1, 0, any), red(9, 1, 0, up)], ['sameSwing']]
	])('judges notes %s', (_, notes, rules) => {
		expect(rulesIn({ notes })).toEqual(rules);
	});

	it('carry the notes they are about', () => {
		const notes = [red(8, 1, 0), red(8, 2, 0), blue(12, 3, 0)];
		const [hint] = playabilityHints({ ...emptyBeatmap(), notes }, tempo);
		expect(hint.objects.notes).toEqual([notes[0], notes[1]]);
	});
});

describe('hints about both hands', () => {
	it.each<[string, Note[], HintRule[]]>([
		['towards each other', [red(8, 1, 0, right), blue(8, 2, 0, left)], ['handClap']],
		['through each other', [red(8, 1, 0), blue(8, 1, 1)], ['blockedPath']],
		['side by side', [red(8, 1, 0), blue(8, 2, 0)], []],
		['outwards from afar', [red(8, 0, 0, left), blue(8, 3, 0, right)], []],
		['close behind each other', [red(8, 0, 0), blue(8.15, 0, 0)], ['closeBehind']]
	])('judges cuts %s', (_, notes, rules) => {
		expect(rulesIn({ notes })).toEqual(rules);
	});

	it('warns of bombs the saber goes through', () => {
		const notes = [red(8, 1, 1)];
		expect(rulesIn({ notes, bombs: [{ beat: 8.5, x: 1, y: 0 }] })).toEqual(['bombInSwing']);
		expect(rulesIn({ notes, bombs: [{ beat: 8.5, x: 2, y: 0 }] })).toEqual([]);
		expect(rulesIn({ notes, bombs: [{ beat: 9, x: 1, y: 0 }] })).toEqual([]);
	});
});

describe('hints about what is in the way', () => {
	it('finds what the middle hides, on its own side only', () => {
		expect(rulesIn({ notes: [red(8, 1, 1), blue(8.3, 1, 1, up)] })).toEqual(['hidden']);
		expect(rulesIn({ notes: [red(8, 1, 1), blue(8.3, 2, 1, up)] })).toEqual([]);
		expect(rulesIn({ notes: [red(8, 1, 1), blue(9, 1, 1, up)] })).toEqual([]);
	});

	it('goes by how fast objects come', () => {
		const beatmap = { ...emptyBeatmap(), notes: [red(8, 0, 0), blue(8.08, 0, 0)] };
		const rulesAt = (noteJumpSpeed: number) =>
			playabilityHints(beatmap, tempo, { noteJumpSpeed, songSeconds: 0 })
				.map(({ rule }) => rule)
				.filter((rule) => rule !== 'short');
		expect(rulesAt(10)).toEqual(['sharedPlace']);
		expect(rulesAt(16)).toEqual(['closeBehind']);
		expect(rulesAt(40)).toEqual([]);
	});

	it('leaves bombs in each other alone, but not a bomb in a note', () => {
		const bomb = { beat: 8, x: 0, y: 0 };
		expect(rulesIn({ bombs: [bomb, { ...bomb }, { ...bomb, beat: 8.02 }] })).toEqual([]);
		expect(rulesIn({ notes: [red(8, 0, 0)], bombs: [bomb] })).toEqual(['sharedPlace']);
	});

	it('finds notes in and behind walls', () => {
		expect(rulesIn({ notes: [red(9, 0, 0)], walls: [wall({})] })).toEqual(['inWall']);
		expect(rulesIn({ notes: [red(9, 0, 0)], walls: [wall({ x: 1 })] })).toEqual(['behindWall']);
		expect(rulesIn({ notes: [red(9, 3, 0)], walls: [wall({ x: 1 })] })).toEqual([]);
	});
});

describe('hints about walls', () => {
	it.each<[string, Wall[], HintRule[]]>([
		['one wide wall', [wall({ x: 1, width: 2 })], ['noRoom']],
		['two walls at once', [wall({ x: 0, width: 2 }), wall({ x: 2, beat: 9 })], ['noRoom']],
		['one after the other', [wall({ x: 1 }), wall({ x: 2, beat: 10 })], []],
		['a wall to duck under', [wall({ width: 4, y: 2, height: 3 })], []],
		['one that is only there for its looks', [wall({ x: 1, width: 2, duration: 0 })], []]
	])('judges %s', (_, walls, rules) => {
		expect(rulesIn({ walls })).toEqual(rules);
	});

	it('counts dodges', () => {
		const walls = (apart: number) =>
			[1, 2, 1, 2].map((x, index) => wall({ x, beat: 8 + index * apart, duration: 0.2 }));
		expect(rulesIn({ walls: walls(0.5) })).toEqual(['dodging']);
		expect(rulesIn({ walls: walls(2) })).toEqual([]);
	});
});

describe('hints about chains', () => {
	const head = red(8, 1, 2);

	it.each<[string, Partial<Chain>, Note[], HintRule[]]>([
		['a plain one', {}, [head], []],
		['one without a head', {}, [], ['chainHead']],
		['one without links', { slices: 1 }, [head], ['chainHead']],
		['one that runs backwards', { tailBeat: 7.5 }, [head], ['chainHead']],
		[
			'one that goes against its cut',
			{ tailX: 3, tailY: 2, slices: 2 },
			[head],
			['chainBend', 'chainGaps']
		],
		['one with a note right after', {}, [head, red(8.4, 1, 0, up)], ['chainRushed']]
	])('judges %s', (_, change, notes, rules) => {
		expect(rulesIn({ notes, chains: [chain(change)] })).toEqual(rules);
	});
});

describe('hints about the whole level', () => {
	const rulesWith = (change: Partial<Beatmap>, songSeconds = 120) =>
		playabilityHints({ ...emptyBeatmap(), ...change }, tempo, { ...facts, songSeconds }).map(
			({ rule }) => rule
		);
	const notes = [red(8, 1, 0), red(200, 1, 0)];
	const basicEvents = Array.from({ length: 240 }, (_, beat) => ({
		beat,
		type: 1,
		value: 1,
		floatValue: 1
	}));

	it('has none for a level that could be ranked', () => {
		expect(rulesWith({ notes, basicEvents })).toEqual([]);
	});

	it('looks at the start, the end, the length and the lights', () => {
		expect(rulesWith({ notes: [red(1, 1, 0), red(200, 1, 0)], basicEvents })).toEqual(['early']);
		expect(rulesWith({ notes, basicEvents }, 101)).toEqual(['lateEnd']);
		expect(rulesWith({ notes, basicEvents }, 90)).toEqual(['afterSong']);
		expect(rulesWith({ notes: [red(8, 1, 0)], basicEvents })).toEqual(['short']);
		expect(rulesWith({ notes })).toEqual(['fewLights']);
	});

	it('looks for chains among the first notes', () => {
		const chains = [chain({ y: 0, tailX: 1, tailY: 0, slices: 3 })];
		expect(rulesWith({ notes, basicEvents, chains })).toEqual(['earlyChain']);
	});
});

describe('hints beyond the grid of the game', () => {
	it('judges places between the cells', () => {
		expect(rulesIn({ notes: [red(8, 5.5, 4), red(8, 6.5, 4)] })).toEqual(['oneSwing']);
		expect(rulesIn({ notes: [red(8, 5.5, 4), blue(8, 5.7, 4)] })).toEqual(['sharedPlace']);
		expect(rulesIn({ notes: [red(8, 1, 0, 1000), red(8.5, 1, 0, 1030)] })).toEqual(['sameSwing']);
	});
});

describe('the picture of a hint', () => {
	it('keeps close objects as far apart as they are', () => {
		const { notes } = hintPicture({ notes: [red(8, 1, 0), red(8.1, 1, 0)] }, tempo, 20);
		expect(notes[0].beat).toBeCloseTo(0);
		expect(notes[1].beat).toBeCloseTo(1);
	});

	it('moves distant objects closer and cuts walls to what is next to them', () => {
		const long = wall({ beat: 4, duration: 100, x: 1 });
		const { notes, walls } = hintPicture({ notes: [red(8, 0, 0)], walls: [long] }, tempo, 10);
		expect(walls[0].beat).toBeCloseTo(0);
		expect(walls[0].duration).toBeCloseTo(1.4);
		expect(notes[0].beat).toBeCloseTo(0.7);
		const { notes: far } = hintPicture({ notes: [red(8, 1, 0), red(9, 1, 0)] }, tempo, 20);
		expect(far[1].beat).toBeCloseTo(1.4);
	});

	it('does not change with the moment of the hint', () => {
		const at = (beat: number) =>
			JSON.stringify(hintPicture({ notes: [red(beat, 1, 0), red(beat, 2, 0)] }, tempo, 16));
		expect(at(8)).toBe(at(16));
	});
});
