/**
 * The patterns that ship with the site. No person made them by hand in this level, so they count like the
 * generator's work for the label of generated levels.
 */
import { CutDirection, type Arc, type Chain, type Note } from '#lib/level/model.ts';
import { patternLists, type Pattern, type PatternContent } from '#lib/shared/patterns.ts';

const [left, right] = [0, 1];
const { up, down, upLeft, upRight, downLeft, downRight } = CutDirection;

function note(beat: number, color: number, x: number, y: number, direction: number): Note {
	return { beat, color, x, y, direction, angleOffset: 0 };
}

/** An arc from one note to a later one of the same hand. */
function arc(head: Note, tail: Note): Arc {
	return {
		beat: head.beat,
		color: head.color,
		x: head.x,
		y: head.y,
		direction: head.direction,
		headMultiplier: 1,
		tailBeat: tail.beat,
		tailX: tail.x,
		tailY: tail.y,
		tailDirection: tail.direction,
		tailMultiplier: 1,
		midAnchor: 0
	};
}

function chain(head: Note, tailY: number): Chain {
	const { beat, color, x, y, direction } = head;
	const tail = { tailBeat: beat + 1 / 8, tailX: x, tailY };
	return { beat, color, x, y, direction, ...tail, slices: 5, squish: 1 };
}

function starter(name: string, tags: string[], objects: Partial<PatternContent>): Pattern {
	const lists = patternLists.map((list) => [
		list,
		(objects[list] || []).map((item) => ({ ...item, source: 'generated' }))
	]);
	return {
		id: `starter-${name.toLowerCase().replaceAll(' ', '-')}`,
		name,
		tags,
		content: Object.fromEntries(lists) as PatternContent,
		isPublic: false,
		isAdopted: false,
		moderation: 'visible'
	};
}

/** Hands take turns, each going down and up. */
function stream(): Note[] {
	return Array.from({ length: 16 }, (_, index) => {
		const color = index % 2;
		const direction = [down, up][Math.floor(index / 2) % 2];
		return note(index / 4, color, 1 + color, 0, direction);
	});
}

/** Both hands at once, far apart, low and high by turns. */
function jumps(): Note[] {
	return [0, 1, 2, 3].flatMap((beat) => {
		const [y, direction] = [
			[0, down],
			[2, up]
		][beat % 2];
		return [note(beat, left, 0, y, direction), note(beat, right, 3, y, direction)];
	});
}

/** Two notes of one hand along each swing. */
function stacks(): Note[] {
	return [0, 1, 2, 3].flatMap((beat) => {
		const direction = [down, up][beat % 2];
		return [left, right].flatMap((color) => [
			note(beat, color, 1 + color, 0, direction),
			note(beat, color, 1 + color, 1, direction)
		]);
	});
}

function diagonals(): Note[] {
	return [
		note(0, left, 0, 0, downLeft),
		note(0.5, right, 3, 0, downRight),
		note(1, left, 1, 2, upRight),
		note(1.5, right, 2, 2, upLeft),
		note(2, left, 0, 0, downLeft),
		note(2.5, right, 3, 0, downRight),
		note(3, left, 1, 2, upRight),
		note(3.5, right, 2, 2, upLeft)
	];
}

/** Long swings that each hand is led along by an arc. */
function arcFlow(): Partial<PatternContent> {
	const hand = (color: number, x: number, start: number) => [
		note(start, color, x, 0, down),
		note(start + 2, color, x, 2, up),
		note(start + 4, color, x, 0, down)
	];
	const lefts = hand(left, 1, 0);
	const rights = hand(right, 2, 1);
	const arcsOf = ([first, second, third]: Note[]) => [arc(first, second), arc(second, third)];
	return { notes: [...lefts, ...rights], arcs: [...arcsOf(lefts), ...arcsOf(rights)] };
}

function chains(): Partial<PatternContent> {
	const heads = [note(0, left, 1, 2, down), note(1, right, 2, 2, down)];
	const returns = [note(2, left, 1, 1, up), note(3, right, 2, 1, up)];
	return { notes: [...heads, ...returns], chains: heads.map((head) => chain(head, 0)) };
}

/** The bombs keep the hand from coming straight back, so the same cut follows twice. */
function bombReset(): Partial<PatternContent> {
	return {
		notes: [
			note(0, left, 1, 0, down),
			note(0, right, 2, 0, down),
			note(2, left, 1, 0, down),
			note(2, right, 2, 0, down)
		],
		bombs: [
			{ beat: 1, x: 1, y: 0 },
			{ beat: 1, x: 2, y: 0 }
		]
	};
}

/** Lean right past the first wall, then left past the second. */
function dodge(): Partial<PatternContent> {
	const wall = (beat: number, x: number) => ({ beat, duration: 1.5, x, y: 0, width: 1, height: 5 });
	return {
		notes: [
			note(0, right, 2, 0, down),
			note(1, right, 3, 1, up),
			note(3, left, 1, 0, down),
			note(4, left, 0, 1, up)
		],
		walls: [wall(0, 1), wall(3, 2)]
	};
}

export const starterPatterns: Pattern[] = [
	starter('Stream', ['stream'], { notes: stream() }),
	starter('Jumps', ['jumps'], { notes: jumps() }),
	starter('Stacks', ['stacks'], { notes: stacks() }),
	starter('Diagonals', ['flow'], { notes: diagonals() }),
	starter('Arc flow', ['arcs'], arcFlow()),
	starter('Chains', ['chains'], chains()),
	starter('Bomb reset', ['bombs'], bombReset()),
	starter('Dodge', ['walls'], dodge())
];
