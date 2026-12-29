/**
 * Who has earned which badge, worked out from the records as they are now. Only levels that everybody can find
 * count, so drafts, unlisted and deleted ones do not; nor does a play on a level of one's own.
 */
import { BoundQuery, surql } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { listable } from '#lib/server/levels/search.ts';
import { badgeRequirements, type BadgeId } from '#lib/shared/badges.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';

/** The accounts that have earned each badge. */
export type Holders = Record<BadgeId, Set<string>>;

export interface CountedLevel {
	ownerId: string;
	songHash: string;
	aiGenerated: boolean;
	upCount: number;
	score: number;
}

export interface CountedPlay {
	userId: string;
	levelId: string;
	authorId: string;
	accuracy: number;
	missCount: number;
	maxCombo: number;
	noteCount: number;
}

/** SurrealQL condition for the plays that count: cleared ones on levels that everybody can find. */
const countedPlay = `(verification = NONE OR verification = 'confirmed')
	AND chart.verification != 'rejected'
	AND level.visibility = 'public' AND level.moderation = 'visible' AND level.takenDown = false
	AND level.filesPurged = false AND level.owner.suspended != true AND user.suspended != true`;

export function levelHolders(levels: CountedLevel[]) {
	const handmade = levels.filter((level) => !level.aiGenerated);
	const songsOf = new Map<string, Set<string>>();
	for (const { ownerId, songHash } of handmade) {
		const songs = songsOf.get(ownerId) || new Set<string>();
		songsOf.set(ownerId, songs.add(songHash));
	}
	const prolific = [...songsOf].filter(([, songs]) => songs.size >= badgeRequirements.levelsByHand);
	const liked = levels.filter(
		({ upCount, score }) =>
			upCount >= badgeRequirements.upRatings && score >= badgeRequirements.ratingScore
	);
	return {
		firstLevel: new Set(levels.map((level) => level.ownerId)),
		byHand: new Set(songsOf.keys()),
		tenByHand: new Set(prolific.map(([ownerId]) => ownerId)),
		wellLiked: new Set(liked.map((level) => level.ownerId))
	};
}

/** Those with a level that enough others have played. */
function playedAuthors(plays: CountedPlay[]): Set<string> {
	const playersOf = new Map<string, { authorId: string; players: Set<string> }>();
	for (const { levelId, authorId, userId } of plays) {
		if (userId === authorId) continue;
		const level = playersOf.get(levelId) || { authorId, players: new Set<string>() };
		level.players.add(userId);
		playersOf.set(levelId, level);
	}
	const busy = [...playersOf.values()].filter(
		({ players }) => players.size >= badgeRequirements.players
	);
	return new Set(busy.map((level) => level.authorId));
}

/** `agreed` are those who take part in the leaderboards: nobody else holds a badge that comes from plays. */
export function playHolders(plays: CountedPlay[], agreed: Set<string>) {
	const ofOthers = plays.filter(
		(play) => play.userId !== play.authorId && play.noteCount >= badgeRequirements.playedNotes
	);
	const unbroken = ofOthers.filter(
		({ missCount, maxCombo, noteCount }) => missCount === 0 && maxCombo >= noteCount
	);
	const accurate = ofOthers.filter((play) => play.accuracy >= badgeRequirements.accuracy);
	const holding = (userIds: Iterable<string>) =>
		new Set([...userIds].filter((userId) => agreed.has(userId)));
	return {
		crowd: holding(playedAuthors(plays)),
		fullCombo: holding(unbroken.map((play) => play.userId)),
		sharp: holding(accurate.map((play) => play.userId))
	};
}

function readLevels(database: Queryable): Promise<CountedLevel[]> {
	const query = new BoundQuery(
		`SELECT record::id(owner) AS ownerId, songHash, aiGenerated, upCount, score FROM level
			WHERE ${listable} `
	);
	const { levelNotes, levelSeconds } = badgeRequirements;
	query.append(surql`AND durationSeconds >= ${levelSeconds}
		AND math::max(difficulties.notes) >= ${levelNotes}`);
	return queryRows<CountedLevel>(database, query);
}

/** Only of players who take part and are not excluded. */
function readPlays(database: Queryable, players: string[]): Promise<CountedPlay[]> {
	const query = new BoundQuery(
		`SELECT record::id(user) AS userId, record::id(level) AS levelId,
			record::id(level.owner) AS authorId, accuracy, missCount, maxCombo,
			chart.noteCount AS noteCount FROM play WHERE ${countedPlay} `
	);
	query.append(surql`AND record::id(user) IN ${players}`);
	return queryRows<CountedPlay>(database, query);
}

export async function findHolders(database: Queryable): Promise<Holders> {
	const players = await queryRows<{ userId: string; excluded: boolean }>(
		database,
		surql`SELECT record::id(user) AS userId, excluded FROM rankingPlayer
			WHERE consentVersion = ${consentVersion}`
	);
	const agreed = players.filter((player) => !player.excluded).map((player) => player.userId);
	const plays = await readPlays(database, agreed);
	return {
		...levelHolders(await readLevels(database)),
		...playHolders(plays, new Set(agreed))
	};
}
