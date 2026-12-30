/** The records of the rankings as they are stored. */
import { RecordId } from 'surrealdb';
import type { PlayFlag } from '#lib/shared/rankings/playFlags.ts';
import type { Measures } from '#lib/shared/rankings/playLimits.ts';
import type { VerificationState } from '#lib/shared/rankings/rankingRules.ts';
import type { PlayAlignment } from '#lib/shared/rankings/verification.ts';
import type { HandResults } from './handResults';

export interface ChartRow {
	id: RecordId;
	level: RecordId;
	author: RecordId;
	versionNumber: number;
	archiveHash: string;
	characteristic: string;
	difficulty: string;
	stars: number;
	starsVersion: number;
	noteCount: number;
	playedSeconds: number;
	maxScore: number;
	playerCount: number;
	isRanked: boolean;
	verification?: VerificationState;
}

/** The play of somebody else whose movement is the most similar, which may be deleted by now. */
export interface NearestPlay extends PlayAlignment {
	play: RecordId;
}

export interface PlayRow {
	id: RecordId;
	chart: RecordId;
	level: RecordId;
	user: RecordId;
	score: number;
	accuracy: number;
	missCount: number;
	maxCombo: number;
	groove: number;
	isBest: boolean;
	isCounting: boolean;
	verification?: VerificationState;
	flags: PlayFlag[];
	measures: Measures;
	nearestPlay?: NearestPlay;
	handResults?: HandResults;
	recording?: string;
	recordingBytes: number;
	receivedAt: { toDate(): Date };
}

export interface PlayerRow {
	id: RecordId;
	user: RecordId;
	consentVersion: number;
	trainingAllowedAt?: { toDate(): Date };
	difficultyAllowedAt?: { toDate(): Date };
	progressAllowedAt?: { toDate(): Date };
	hintsAllowedAt?: { toDate(): Date };
	country?: string;
	excluded: boolean;
	groove: number;
	countingPlays: number;
	playCount: number;
	averageAccuracy: number;
	pastPlaces: number[];
	playedUntil?: { toDate(): Date };
}

/** SurrealQL condition for the players everybody can see. */
export const shownPlayer = 'excluded = false AND groove > 0 AND user.suspended != true';

/** SurrealQL condition for charts: theirs is the version of the level that everybody can find and play now. */
export const isOnSite = `(level.visibility = 'public' AND level.moderation = 'visible'
	AND level.takenDown != true AND level.filesPurged != true AND level.owner.suspended != true
	AND level.versionNumber = versionNumber)`;

export function newRankingId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

export function chartRecord(id: string): RecordId {
	return new RecordId('chart', id);
}

export function playRecord(id: string): RecordId {
	return new RecordId('play', id);
}

/** A player's record has the id of the account. */
export function playerRecord(userId: string): RecordId {
	return new RecordId('rankingPlayer', userId);
}

/** Nothing gives groove or a place while it waits for a person, or after one has said no. */
export function isCleared(state: VerificationState | undefined): boolean {
	return state === undefined || state === 'confirmed';
}
