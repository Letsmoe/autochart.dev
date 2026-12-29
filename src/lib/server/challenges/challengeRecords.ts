/** Challenges as they are stored. */
import { RecordId, surql, type DateTime } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import type { ChallengeTimes } from '#lib/shared/challenges.ts';
import type { SongLicenceId } from '#lib/shared/songLicences.ts';

export interface Challenge extends ChallengeTimes {
	id: string;
	title: string;
	songName: string;
	songAuthorName: string;
	songLicence: SongLicenceId;
	songSource: string;
	songHash: string;
	songExtension: string;
	durationSeconds: number;
	fingerprint: Uint32Array;
}

type TimeField = keyof ChallengeTimes;

interface ChallengeRow
	extends Omit<Challenge, TimeField | 'fingerprint'>, Record<TimeField, DateTime> {
	fingerprint: ArrayBuffer;
}

const challengeId = /^[a-z0-9]{8,40}$/;

export function challengeRecord(id: string): RecordId {
	return new RecordId('challenge', id);
}

function toChallenge(row: ChallengeRow): Challenge {
	return {
		...row,
		fingerprint: new Uint32Array(row.fingerprint),
		mappingStartsAt: new Date(row.mappingStartsAt.toISOString()),
		mappingEndsAt: new Date(row.mappingEndsAt.toISOString()),
		votingEndsAt: new Date(row.votingEndsAt.toISOString())
	};
}

export async function findChallenge(
	database: Queryable,
	id: string
): Promise<Challenge | undefined> {
	if (!challengeId.test(id)) return undefined;
	const row = await queryFirst<ChallengeRow>(
		database,
		surql`SELECT *, record::id(id) AS id FROM ${challengeRecord(id)}`
	);
	if (!row) return undefined;
	return toChallenge(row);
}

/** The newest first, also those that are only planned. */
export async function listChallenges(database: Queryable): Promise<Challenge[]> {
	const rows = await queryRows<ChallengeRow>(
		database,
		surql`SELECT *, record::id(id) AS id FROM challenge ORDER BY mappingStartsAt DESC`
	);
	return rows.map(toChallenge);
}

/** The one that started last, which stays current until the next one starts. */
export async function findCurrentChallenge(
	database: Queryable,
	now: Date
): Promise<Challenge | undefined> {
	const row = await queryFirst<ChallengeRow>(
		database,
		surql`SELECT *, record::id(id) AS id FROM challenge WHERE mappingStartsAt <= ${now}
			ORDER BY mappingStartsAt DESC LIMIT 1`
	);
	if (!row) return undefined;
	return toChallenge(row);
}
