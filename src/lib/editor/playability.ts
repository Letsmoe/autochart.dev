/** Hints for patterns that players cannot hit or can hardly see coming. */
import { CutDirection, type Beatmap, type Bomb, type Note, type Wall } from '#lib/level/index.ts';
import type { TempoMap } from '#lib/level/index.ts';

export interface Hint {
	beat: number;
	message: string;
}

const sameMomentSeconds = 0.01;
const quickRepeatSeconds = 0.6;
const tooFastSeconds = 0.09;
const hiddenSeconds = 0.2;
const earliestNoteSeconds = 1.5;
const maxHints = 200;

/** The direction of each cut as a step in the grid. */
const steps = [
	[0, 1],
	[0, -1],
	[-1, 0],
	[1, 0],
	[-1, 1],
	[1, 1],
	[-1, -1],
	[1, -1],
	[0, 0]
];

interface Timed<Item> {
	item: Item;
	seconds: number;
}

function timed<Item extends { beat: number }>(items: Item[], tempo: TempoMap): Timed<Item>[] {
	return items
		.map((item) => ({ item, seconds: tempo.seconds(item.beat) }))
		.sort((first, second) => first.seconds - second.seconds);
}

function handName(note: Note): string {
	return ['Left', 'Right'][note.color] || 'A';
}

/** Whether two cuts in a row swing the same way, which needs a reset in between. */
export function sameSwing(first: Note, second: Note): boolean {
	if (first.direction === CutDirection.any || second.direction === CutDirection.any) {
		return false;
	}
	const [firstX, firstY] = steps[first.direction];
	const [secondX, secondY] = steps[second.direction];
	return firstX * secondX + firstY * secondY > 0;
}

function handHint(previous: Timed<Note>, next: Timed<Note>): string | undefined {
	const gap = next.seconds - previous.seconds;
	const hand = handName(next.item);
	if (gap < sameMomentSeconds) {
		return stackHint(previous.item, next.item);
	}
	if (gap < tooFastSeconds) {
		return `${hand} hand: two cuts within ${Math.round(gap * 1000)} ms.`;
	}
	if (gap < quickRepeatSeconds && sameSwing(previous.item, next.item)) {
		return `${hand} hand: the same swing twice without time to draw back.`;
	}
	return undefined;
}

/** Notes of one hand at one moment are cut in one swing, so they have to lie along it. */
function stackHint(first: Note, second: Note): string | undefined {
	const [stepX, stepY] = steps[first.direction];
	const across = (second.x - first.x) * stepY - (second.y - first.y) * stepX;
	if (first.direction !== CutDirection.any && across !== 0) {
		return `${handName(first)} hand: notes of one moment that one swing cannot reach.`;
	}
	return undefined;
}

function handHints(notes: Timed<Note>[]): Hint[] {
	const latest: (Timed<Note> | undefined)[] = [];
	const hints: Hint[] = [];
	for (const note of notes) {
		const previous = latest[note.item.color];
		latest[note.item.color] = note;
		if (previous === undefined) {
			continue;
		}
		const message = handHint(previous, note);
		if (message !== undefined) {
			hints.push({ beat: note.item.beat, message });
		}
	}
	return hints;
}

/** Notes and bombs that share a place, and notes behind one in the middle. */
function placeHints(objects: Timed<Note | Bomb>[]): Hint[] {
	const hints: Hint[] = [];
	const latest = new Map<string, number>();
	let blocker = -Infinity;
	for (const { item, seconds } of objects) {
		const place = `${item.x}/${item.y}`;
		if (seconds - (latest.get(place) || -Infinity) < sameMomentSeconds) {
			hints.push({ beat: item.beat, message: 'Two objects share one place.' });
		}
		latest.set(place, seconds);
		const gap = seconds - blocker;
		if (
			gap > sameMomentSeconds &&
			gap < hiddenSeconds &&
			item.y === 1 &&
			item.x >= 1 &&
			item.x <= 2
		) {
			hints.push({ beat: item.beat, message: 'Hidden behind the note just before it.' });
		}
		if ('color' in item && item.y === 1 && (item.x === 1 || item.x === 2)) {
			blocker = seconds;
		}
	}
	return hints;
}

function isInside(object: Note | Bomb, wall: Wall): boolean {
	const inColumns = object.x >= wall.x && object.x < wall.x + wall.width;
	return inColumns && object.y >= wall.y && object.y < wall.y + wall.height;
}

function wallHints(objects: Timed<Note | Bomb>[], walls: Wall[], tempo: TempoMap): Hint[] {
	const spans = timed(walls, tempo);
	let next = 0;
	let open: Timed<Wall>[] = [];
	const hints: Hint[] = [];
	for (const { item, seconds } of objects) {
		while (next < spans.length && spans[next].seconds <= seconds) {
			open.push(spans[next]);
			next++;
		}
		open = open.filter(({ item: wall }) => wall.beat + wall.duration >= item.beat);
		if (open.some(({ item: wall }) => isInside(item, wall))) {
			hints.push({ beat: item.beat, message: 'A note or bomb is inside a wall.' });
		}
	}
	return hints;
}

export function playabilityHints(beatmap: Beatmap, tempo: TempoMap): Hint[] {
	const notes = timed(beatmap.notes, tempo);
	const objects = timed<Note | Bomb>([...beatmap.notes, ...beatmap.bombs], tempo);
	const hints = [
		...handHints(notes),
		...placeHints(objects),
		...wallHints(objects, beatmap.walls, tempo)
	];
	if (notes.length > 0 && notes[0].seconds < earliestNoteSeconds) {
		const message = 'The first note comes before the player is ready.';
		hints.push({ beat: notes[0].item.beat, message });
	}
	return hints.sort((first, second) => first.beat - second.beat).slice(0, maxHints);
}
