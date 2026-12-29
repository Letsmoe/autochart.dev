/** The places of a level where players miss most, from what the server counted. */
import type { Note, TempoMap } from '#lib/level/index.ts';
import type { MissedDifficulty, MissedNote } from '#lib/shared/rankings/missedNotes.ts';

export interface MissedSpot {
	beat: number;
	seconds: number;
	/** The highest among its notes, from 0 to 1. */
	missShare: number;
}

const toleranceMilliseconds = 4;
/** Notes missed less often than this make no spot. */
const smallestShare = 0.25;
const sameSpotSeconds = 1;
const mostSpots = 10;

function isSameNote(note: Note, seconds: number, missed: MissedNote): boolean {
	const offset = Math.abs(seconds * 1000 - missed.milliseconds);
	const isSameCut = note.color === missed.color && note.direction === missed.direction;
	const isSamePlace = note.x === missed.x && note.y === missed.y;
	return offset <= toleranceMilliseconds && isSameCut && isSamePlace;
}

/** Only notes that are still as they were played. */
function stillThere(notes: Note[], tempo: TempoMap, missed: MissedNote[]): MissedSpot[] {
	const often = missed.filter(({ missShare }) => missShare >= smallestShare);
	const found = notes.map((note) => {
		const seconds = tempo.seconds(note.beat);
		const match = often.find((candidate) => isSameNote(note, seconds, candidate));
		if (!match) return undefined;
		return { beat: note.beat, seconds, missShare: match.missShare };
	});
	return found.filter((spot) => spot !== undefined);
}

/** Joins notes in quick succession into one spot. In the order of time, as are `notes`. */
function joined(spots: MissedSpot[]): MissedSpot[] {
	const result: MissedSpot[] = [];
	let latestSeconds = -Infinity;
	for (const spot of spots) {
		const previous = result.at(-1);
		const isClose = spot.seconds - latestSeconds <= sameSpotSeconds;
		latestSeconds = spot.seconds;
		if (previous && isClose) {
			previous.missShare = Math.max(previous.missShare, spot.missShare);
			continue;
		}
		result.push({ ...spot });
	}
	return result;
}

export function missedSpots(notes: Note[], tempo: TempoMap, missed: MissedNote[]): MissedSpot[] {
	const spots = joined(stillThere(notes, tempo, missed));
	const worst = spots
		.sort((first, second) => second.missShare - first.missShare)
		.slice(0, mostSpots);
	return worst.sort((first, second) => first.seconds - second.seconds);
}

/** Empty for a visitor who is not the maker of the level. */
export async function loadMissedNotes(levelId: string): Promise<MissedDifficulty[]> {
	try {
		const response = await fetch(`/api/levels/${encodeURIComponent(levelId)}/missed-notes`);
		if (!response.ok) return [];
		const { difficulties } = (await response.json()) as { difficulties: MissedDifficulty[] };
		return difficulties;
	} catch (failure) {
		console.warn('Where players miss could not be loaded', failure);
		return [];
	}
}
