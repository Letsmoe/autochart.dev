/** Which notes were hit and missed: kept with each play as numbers only, added up per chart. */
import type { ChartObject } from './chartObjects';
import type { ScoredPlay } from './recalculatedScore';

const results = { unplayed: 0, hit: 1, missed: 2 };

export interface PlayResults {
	userId: string;
	noteResults: Uint8Array;
}

export interface NoteShare {
	/** Who played the note. */
	playerCount: number;
	/** The mean of what share of their plays each of them missed it in. */
	missShare: number;
}

/** One byte for each note, in the order of the objects. */
export function noteResultsOf(objects: ChartObject[], hits: ScoredPlay['hits']): Uint8Array {
	const notes = objects.filter(({ kind }) => kind === 'note');
	const indexOf = new Map(notes.map((note, index) => [note, index]));
	const played = new Uint8Array(notes.length);
	for (const { event, object } of hits) {
		const index = indexOf.get(object);
		if (index === undefined) continue;
		played[index] = results.missed;
		if (event.kind === 'cut') played[index] = results.hit;
	}
	return played;
}

/** Per player what share of their plays of one note they missed. */
function missSharesByPlayer(plays: PlayResults[], noteIndex: number): number[] {
	const counts = new Map<string, { played: number; missed: number }>();
	for (const { userId, noteResults } of plays) {
		const result = noteResults[noteIndex];
		if (!result) continue;
		const count = counts.get(userId) || { played: 0, missed: 0 };
		count.played += 1;
		count.missed += Number(result === results.missed);
		counts.set(userId, count);
	}
	return [...counts.values()].map(({ played, missed }) => missed / played);
}

/** Each player counts once, however often they played. */
export function noteShares(plays: PlayResults[], noteCount: number): NoteShare[] {
	return Array.from({ length: noteCount }, (_, noteIndex) => {
		const shares = missSharesByPlayer(plays, noteIndex);
		const sum = shares.reduce((total, share) => total + share, 0);
		return { playerCount: shares.length, missShare: sum / Math.max(1, shares.length) };
	});
}
