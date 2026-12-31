/** Short ways to write the beatmaps of the lessons. */
import {
	CutDirection,
	emptyBeatmap,
	type Arc,
	type BasicEvent,
	type Beatmap,
	type Bomb,
	type Chain,
	type Note,
	type Wall
} from '#lib/level/index.ts';

export const left = 0;
export const right = 1;
export const { up, down, any } = CutDirection;

export function note(
	beat: number,
	color: number,
	x: number,
	y: number,
	direction: number = any
): Note {
	return { beat, color, x, y, direction, angleOffset: 0 };
}

export function bomb(beat: number, x: number, y: number): Bomb {
	return { beat, x, y };
}

/** A wall from the floor to the ceiling, one column wide. */
export function wall(beat: number, x: number, duration = 1): Wall {
	return { beat, x, y: 0, width: 1, height: 5, duration };
}

export function arc(head: Note, tail: Note): Arc {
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

/** A chain downwards from a note that is cut downwards. */
export function chain(head: Note): Chain {
	const { beat, color, x, y, direction } = head;
	const tail = { tailBeat: beat + 1 / 16, tailX: x, tailY: 0 };
	return { beat, color, x, y, direction, ...tail, slices: 5, squish: 1 };
}

export function light(beat: number, type: number, value = 2): BasicEvent {
	return { beat, type, value, floatValue: 1 };
}

export function beatmapOf(parts: Partial<Beatmap>): Beatmap {
	return { ...emptyBeatmap(), ...parts };
}

/** A note on each of the beats, the hands and directions in turn. */
export function run(beats: number[], hands: number[], directions: number[] = [any]): Note[] {
	return beats.map((beat, index) => {
		const color = hands[index % hands.length];
		return note(beat, color, 1 + color, 0, directions[index % directions.length]);
	});
}

export function every(step: number, from: number, until: number): number[] {
	return Array.from({ length: Math.round((until - from) / step) }, (_, index) => {
		return from + index * step;
	});
}
