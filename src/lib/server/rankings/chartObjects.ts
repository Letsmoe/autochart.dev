/** What a player can hit in a difficulty, and how the game scores it. */
import { type Arc, type Chain, type Difficulty, type Note, TempoMap } from '#lib/level/index.ts';

export type ObjectKind = 'note' | 'link' | 'bomb';

/** The points of a cut: each part runs from its lowest to its highest with how well it was done. */
export interface CutPoints {
	before: readonly [number, number];
	center: number;
	after: readonly [number, number];
	/** Given for any good cut. */
	fixed: number;
}

export interface ChartObject {
	kind: ObjectKind;
	seconds: number;
	x: number;
	y: number;
	/** A `SaberColor`, or -1 for bombs. */
	color: number;
	points: CutPoints;
}

const linkPoints: CutPoints = { before: [0, 0], center: 0, after: [0, 0], fixed: 20 };
const bombPoints: CutPoints = { before: [0, 0], center: 0, after: [0, 0], fixed: 0 };
const highestBefore = 70;
const highestCenter = 15;
const highestAfter = 30;
const highestMultiplier = 8;
const sameBeat = 0.001;
const rightmostColumn = 3;

interface Place {
	beat: number;
	x: number;
	y: number;
	color: number;
}

function isSamePlace(note: Note, place: Place): boolean {
	const isSameCell = note.x === place.x && note.y === place.y;
	return isSameCell && note.color === place.color && Math.abs(note.beat - place.beat) < sameBeat;
}

function tailOf({ tailBeat, tailX, tailY, color }: Arc): Place {
	return { beat: tailBeat, x: tailX, y: tailY, color };
}

/** Arcs give the part of the swing on their side, and a chain's head earns nothing after the cut. */
function pointsOf(note: Note, arcs: Arc[], chains: Chain[]): CutPoints {
	const points = {
		before: [0, highestBefore] as [number, number],
		center: highestCenter,
		after: [0, highestAfter] as [number, number],
		fixed: 0
	};
	if (arcs.some((arc) => isSamePlace(note, arc))) points.after = [highestAfter, highestAfter];
	if (arcs.some((arc) => isSamePlace(note, tailOf(arc)))) {
		points.before = [highestBefore, highestBefore];
	}
	if (chains.some((chain) => isSamePlace(note, chain))) points.after = [0, 0];
	return points;
}

/** The parts of a chain behind its head. */
function linksOf(chain: Chain, tempo: TempoMap): ChartObject[] {
	const count = Math.max(0, chain.slices - 1);
	const start = tempo.seconds(chain.beat);
	const end = tempo.seconds(chain.tailBeat);
	return Array.from({ length: count }, (_, index) => ({
		kind: 'link',
		seconds: start + ((end - start) * (index + 1)) / count,
		x: chain.x,
		y: chain.y,
		color: chain.color,
		points: linkPoints
	}));
}

/** In the order of time. */
export function chartObjects(difficulty: Difficulty, beatsPerMinute: number): ChartObject[] {
	const { notes, bombs, arcs, chains, bpmEvents } = difficulty.beatmap;
	const tempo = new TempoMap(beatsPerMinute, bpmEvents);
	const objects: ChartObject[] = [
		...notes.map((note) => ({
			kind: 'note' as const,
			seconds: tempo.seconds(note.beat),
			x: note.x,
			y: note.y,
			color: note.color,
			points: pointsOf(note, arcs, chains)
		})),
		...chains.flatMap((chain) => linksOf(chain, tempo)),
		...bombs.map(({ beat, x, y }) => ({
			kind: 'bomb' as const,
			seconds: tempo.seconds(beat),
			x,
			y,
			color: -1,
			points: bombPoints
		}))
	];
	return objects.sort((first, second) => first.seconds - second.seconds);
}

/** The game mirrors a level for left-handed players. */
export function mirroredObjects(objects: ChartObject[]): ChartObject[] {
	return objects.map((object) => {
		let { color } = object;
		if (object.kind !== 'bomb') color = 1 - color;
		return { ...object, x: rightmostColumn - object.x, color };
	});
}

/** Doubles with a run of hits, halves with every mistake. */
export class Multiplier {
	value = 1;
	private progress = 0;

	hit(): number {
		if (this.value === highestMultiplier) return this.value;
		this.progress++;
		if (this.progress >= this.value * 2) {
			this.value *= 2;
			this.progress = 0;
		}
		return this.value;
	}

	mistake(): void {
		this.progress = 0;
		this.value = Math.max(1, this.value / 2);
	}
}

export function maxScoreOf(objects: ChartObject[]): number {
	const multiplier = new Multiplier();
	return objects
		.filter(({ kind }) => kind !== 'bomb')
		.reduce((sum, { points }) => {
			const best = points.before[1] + points.center + points.after[1] + points.fixed;
			return sum + best * multiplier.hit();
		}, 0);
}
