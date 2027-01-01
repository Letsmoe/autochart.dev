/** The score of a play, worked out again from its events and the notes of the level. */
import { recordedColumn, recordedRow } from '#lib/level/mappingExtensions.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { Multiplier } from '#lib/shared/rankings/multiplier.ts';
import type { ChartObject } from './chartObjects';
import type { PlayEvent } from './recording';

const sameNoteSeconds = 0.01;
/** The game does not bring up notes at the very end of some songs. */
const unseenShare = 0.02;
/** Metres from the middle of a note at which a cut earns nothing for being exact. */
const widestCut = 0.3;

export interface ScoredPlay {
	score: number;
	missCount: number;
	maxCombo: number;
	/** Every note event with the note it belongs to. */
	hits: { event: PlayEvent; object: ChartObject }[];
}

function refuse(reason: string): never {
	throw new RequestError(422, `The recording does not fit the level: ${reason}.`);
}

function keyOf(kind: string, color: number, x: number, y: number): string {
	return [kind, color, x, y].join('/');
}

function eventKey(event: PlayEvent): string {
	if (event.kind === 'bomb') return keyOf('bomb', -1, event.x, event.y);
	if (event.isLink) return keyOf('link', event.color, 0, 0);
	return keyOf('note', event.color, event.x, event.y);
}

/** The game places links along a curve, so only their colour and time tell which one it was. */
function objectKey({ kind, color, x, y }: ChartObject): string {
	if (kind === 'link') return keyOf(kind, color, 0, 0);
	return keyOf(kind, color, recordedColumn(x), recordedRow(y));
}

/** Hands out every note once. */
class OpenNotes {
	private readonly notes = new Map<string, ChartObject[]>();

	constructor(objects: ChartObject[]) {
		for (const object of objects) {
			const key = objectKey(object);
			this.notes.set(key, [...this.listOf(key), object]);
		}
	}

	take(event: PlayEvent): ChartObject {
		const open = this.listOf(eventKey(event));
		const index = open.findIndex(
			({ seconds }) => Math.abs(seconds - event.noteSeconds) < sameNoteSeconds
		);
		if (index === -1) return refuse('it has a note that the level does not have');
		return open.splice(index, 1)[0];
	}

	countLeft(): number {
		const left = [...this.notes.values()].flat();
		return left.filter(({ kind }) => kind !== 'bomb').length;
	}

	private listOf(key: string): ChartObject[] {
		return this.notes.get(key) || [];
	}
}

function ratedPoints([lowest, highest]: readonly [number, number], rating: number): number {
	return Math.round(lowest + (highest - lowest) * rating);
}

export function cutScore(event: PlayEvent, { points }: ChartObject): number {
	const exactness = 1 - Math.min(1, event.cutDistance / widestCut);
	return (
		ratedPoints(points.before, event.beforeRating) +
		Math.round(points.center * exactness) +
		ratedPoints(points.after, event.afterRating) +
		points.fixed
	);
}

/** The game counts notes in the order they were due, whenever they were cut. */
function countedSeconds(event: PlayEvent): number {
	if (event.kind === 'wallStart') return event.seconds;
	return event.noteSeconds;
}

export function recalculatedScore(objects: ChartObject[], events: PlayEvent[]): ScoredPlay {
	const open = new OpenNotes(objects);
	const multiplier = new Multiplier();
	const play: ScoredPlay = { score: 0, missCount: 0, maxCombo: 0, hits: [] };
	let combo = 0;
	const counted = events
		.filter(({ kind }) => kind !== 'wallEnd')
		.sort((first, second) => countedSeconds(first) - countedSeconds(second));
	for (const event of counted) {
		if (event.kind === 'wallStart') {
			multiplier.mistake();
			combo = 0;
			continue;
		}
		const object = open.take(event);
		play.hits.push({ event, object });
		if (event.kind !== 'cut') {
			multiplier.mistake();
			combo = 0;
			if (event.kind !== 'bomb') play.missCount++;
			continue;
		}
		combo++;
		play.maxCombo = Math.max(play.maxCombo, combo);
		play.score += cutScore(event, object) * multiplier.hit();
	}
	const unseen = open.countLeft();
	if (unseen > Math.max(1, objects.length * unseenShare)) {
		return refuse('notes of the level are missing in it');
	}
	play.missCount += unseen;
	return play;
}
