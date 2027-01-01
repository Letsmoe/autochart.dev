/** A level the way the checks look at it: in seconds, in time order, with the sides that objects come from. */
import {
	laneRotations,
	type Beatmap,
	type Bomb,
	type Chain,
	type Note,
	type TempoMap,
	type Wall
} from '#lib/level/index.ts';
import { jumpSpeedChange } from '#lib/preview/jumpSpeed.ts';
import type { Hint, HintObjects } from './hint';

/** What is known besides the beatmap. */
export interface LevelFacts {
	/** Metres per second. */
	noteJumpSpeed: number;
	songSeconds: number;
}

export interface Timed<Item> {
	item: Item;
	seconds: number;
}

/** Objects closer than this belong to one moment. */
export const sameMomentSeconds = 0.01;
/** Objects in one place closer than this are inside each other. */
export const touchingMetres = 0.5;
/** Shorter walls are only there for their looks: they are gone before anybody runs into them. */
const shortestWallSeconds = 0.0138;
const defaultJumpSpeed = 10;
const slowestJumpSpeed = 1;

function timed<Item extends { beat: number }>(items: Item[], tempo: TempoMap): Timed<Item>[] {
	return items
		.map((item) => ({ item, seconds: tempo.seconds(item.beat) }))
		.sort((first, second) => first.seconds - second.seconds);
}

export class JudgedLevel {
	readonly notes: Timed<Note>[];
	readonly bombs: Timed<Bomb>[];
	/** Notes and bombs. */
	readonly objects: Timed<Note | Bomb>[];
	/** Without those that are only there for their looks. */
	readonly walls: Timed<Wall>[];
	readonly chains: Timed<Chain>[];
	private readonly rotationAt: (beat: number) => number;

	constructor(
		readonly beatmap: Beatmap,
		readonly tempo: TempoMap,
		readonly facts: LevelFacts | undefined
	) {
		this.notes = timed(beatmap.notes, tempo);
		this.bombs = timed(beatmap.bombs, tempo);
		this.objects = timed<Note | Bomb>([...beatmap.notes, ...beatmap.bombs], tempo);
		this.walls = timed(beatmap.walls, tempo).filter(
			({ item, seconds }) =>
				tempo.seconds(item.beat + item.duration) - seconds >= shortestWallSeconds
		);
		this.chains = timed(beatmap.chains, tempo);
		this.rotationAt = laneRotations(beatmap.rotationEvents);
	}

	/** Whether objects of two beats come from the same side of the player. */
	isSameSide(firstBeat: number, secondBeat: number): boolean {
		return this.rotationAt(firstBeat) === this.rotationAt(secondBeat);
	}

	/** Metres per second at which objects come at a moment. */
	speedAt(seconds: number): number {
		const speed = this.facts?.noteJumpSpeed || defaultJumpSpeed;
		const events = this.beatmap.jumpSpeedEvents;
		if (events.length === 0) {
			return Math.max(slowestJumpSpeed, speed);
		}
		return Math.max(slowestJumpSpeed, speed + jumpSpeedChange(events, this.tempo, seconds));
	}
}

export type Check = (level: JudgedLevel) => Hint[];

export function isNote(item: Note | Bomb): item is Note {
	return 'color' in item;
}

/** Sorts notes and bombs into their lists. */
export function objectsOf(...items: (Note | Bomb)[]): HintObjects {
	return { notes: items.filter(isNote), bombs: items.filter((item) => !isNote(item)) };
}

interface Cell {
	x: number;
	y: number;
}

export function isSamePlace(first: Cell, second: Cell): boolean {
	return Math.abs(first.x - second.x) < 0.5 && Math.abs(first.y - second.y) < 0.5;
}

export function handName(note: Note): string {
	return ['Left', 'Right'][note.color] || 'A';
}

/** Degrees counterclockwise from "to the right". */
export function wayBetween(from: Cell, to: Cell): number {
	return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}
