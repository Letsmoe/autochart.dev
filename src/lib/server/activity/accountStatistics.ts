/** What is stored about one account, in numbers. Callers have to check with `requireActivityReader` first. */
import { BoundQuery, surql, type DateTime } from 'surrealdb';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { listable } from '#lib/server/levels/search.ts';
import type { AccountStatistics } from '#lib/shared/activity.ts';

interface LevelTotals {
	total: number;
	downloads: number;
	thumbsUp: number;
	thumbsDown: number;
	bytes: number;
}

interface SizeTotals {
	total: number;
	bytes: number;
}

interface PlayTotals extends SizeTotals {
	flagged: number;
	/** Missing without any plays. */
	lastAt?: DateTime;
}

/** The only row of a grouped query. */
function readTotals<Row>(
	database: Queryable,
	fields: string,
	table: string,
	userId: string,
	owner: 'owner' | 'user' | 'author' = 'owner'
): Promise<Row | undefined> {
	const query = new BoundQuery(`SELECT ${fields} FROM ${table} WHERE ${owner} = `);
	return queryFirst<Row>(database, query.append(surql`${userRecord(userId)} GROUP ALL`));
}

async function readLevels(
	database: Queryable,
	userId: string
): Promise<LevelTotals & { public: number }> {
	const levels = await readTotals<LevelTotals>(
		database,
		`count() AS total, math::sum(downloadCount) AS downloads, math::sum(upCount) AS thumbsUp,
			math::sum(downCount) AS thumbsDown, math::sum(archiveSize) AS bytes`,
		'level',
		userId
	);
	if (!levels) return { total: 0, public: 0, downloads: 0, thumbsUp: 0, thumbsDown: 0, bytes: 0 };
	const listed = await queryFirst<{ total: number }>(
		database,
		new BoundQuery(`SELECT count() AS total FROM level WHERE ${listable} AND owner = `).append(
			surql`${userRecord(userId)} GROUP ALL`
		)
	);
	return { ...levels, public: listed?.total || 0 };
}

async function readUnfinished(database: Queryable, userId: string): Promise<SizeTotals> {
	const unfinished = await readTotals<SizeTotals>(
		database,
		'count() AS total, math::sum(contentBytes + songBytes) AS bytes',
		'levelInProgress',
		userId
	);
	return unfinished || { total: 0, bytes: 0 };
}

async function readPlays(database: Queryable, userId: string) {
	const plays = await readTotals<PlayTotals>(
		database,
		`count() AS total, count(array::len(flags) > 0) AS flagged,
			math::sum(recordingBytes) AS bytes, time::max(receivedAt) AS lastAt`,
		'play',
		userId,
		'user'
	);
	if (!plays) return { total: 0, flagged: 0, bytes: 0 };
	return { ...plays, lastAt: plays.lastAt?.toISOString() };
}

async function readHeadsets(
	database: Queryable,
	userId: string
): Promise<AccountStatistics['headsets']> {
	const headsets = await readTotals<{ total: number; lastSeenAt?: DateTime }>(
		database,
		'count() AS total, time::max(lastSeenAt) AS lastSeenAt',
		'headset',
		userId
	);
	if (!headsets) return { count: 0 };
	return { count: headsets.total, lastSeenAt: headsets.lastSeenAt?.toISOString() };
}

async function readGiven(database: Queryable, userId: string): Promise<AccountStatistics['given']> {
	const counted = 'count() AS total';
	const [ratings, comments, sectionComments] = await Promise.all([
		readTotals<{ total: number }>(database, counted, 'levelRating', userId, 'user'),
		readTotals<{ total: number }>(database, counted, 'levelComment', userId, 'author'),
		readTotals<{ total: number }>(database, counted, 'sectionComment', userId, 'author')
	]);
	const commentCount = (comments?.total || 0) + (sectionComments?.total || 0);
	return { ratings: ratings?.total || 0, comments: commentCount };
}

async function readHeadsetSongBytes(database: Queryable, userId: string): Promise<number> {
	const songs = await readTotals<{ bytes: number }>(
		database,
		'math::sum(fileBytes) AS bytes',
		'headsetSong',
		userId
	);
	return songs?.bytes || 0;
}

export async function readAccountStatistics(
	database: Queryable,
	userId: string
): Promise<AccountStatistics> {
	const user = userRecord(userId);
	const [levels, unfinished, given, headsets, headsetSongs, plays, ranking, exclusion] =
		await Promise.all([
			readLevels(database, userId),
			readUnfinished(database, userId),
			readGiven(database, userId),
			readHeadsets(database, userId),
			readHeadsetSongBytes(database, userId),
			readPlays(database, userId),
			queryFirst<{ groove: number; countingPlays: number }>(
				database,
				surql`SELECT groove, countingPlays FROM rankingPlayer WHERE user = ${user}`
			),
			queryFirst(database, surql`SELECT id FROM rankingExclusion WHERE user = ${user}`)
		]);
	const { bytes: levelBytes, ...levelCounts } = levels;
	const { bytes: recordings, ...playCounts } = plays;
	return {
		levels: { ...levelCounts, unfinished: unfinished.total },
		given,
		headsets,
		plays: playCounts,
		ranking,
		isExcluded: exclusion !== undefined,
		storedBytes: { levels: levelBytes, unfinished: unfinished.bytes, headsetSongs, recordings }
	};
}
