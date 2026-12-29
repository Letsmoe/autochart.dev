/**
 * What a linked headset shows of its owner's friends. Of their plays it only gets those that are on the
 * leaderboards for everybody anyway.
 */
import { BoundQuery, surql, type RecordId, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { publicLevelsOf, type PublicLevel } from '#lib/server/levels/publicApi.ts';
import { isOnSite, shownPlayer } from '#lib/server/rankings/rankingRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { Person, Relation } from '#lib/shared/friends.ts';
import { blockedRecords } from './friendRecords';
import type { Friends } from './friends';

/** The shape the mod reads. Fields may be added, but none changed or removed. */
export interface FriendPlay {
	characteristic: string;
	difficulty: string;
	score: number;
	/** 0 to 1. */
	accuracy: number;
	missCount: number;
	isBeingChecked: boolean;
	/** ISO 8601 */
	receivedAt: string;
	/** The viewer's own best of the same difficulty, if it is on the board. */
	ownAccuracy?: number;
	beatsYou: boolean;
	level: PublicLevel;
}

export interface HeadsetFriend extends Person {
	/** The latest ones, newest first. */
	plays: FriendPlay[];
	/** On how many difficulties the friend has the better score. */
	beatCount: number;
}

export interface HeadsetFriendList {
	friends: HeadsetFriend[];
	requests: Person[];
}

export interface FriendRecentPlays {
	plays: FriendPlay[];
	beatYou: FriendPlay[];
}

export interface FoundPlayer extends Person {
	relation: Relation;
}

const playsInList = 3;
const playsOfFriend = 20;
const foundPlayers = 20;
const nameLength = 50;

interface PlayRow {
	chart: RecordId;
	user: RecordId;
	score: number;
	accuracy: number;
	missCount: number;
	verification?: string;
	receivedAt: { toDate(): Date };
}

interface ChartName {
	id: RecordId;
	level: RecordId;
	characteristic: string;
	difficulty: string;
}

/** A friend's play with what is needed to show it, before its level is read. */
interface ShownPlay {
	play: PlayRow;
	chart: ChartName;
	own: PlayRow | undefined;
}

interface Comparison {
	charts: Map<string, ChartName>;
	own: Map<string, PlayRow>;
}

function isBetter({ play, own }: ShownPlay): boolean {
	return own !== undefined && play.score > own.score;
}

function shownPlays(plays: PlayRow[], { charts, own }: Comparison): ShownPlay[] {
	return plays.flatMap((play) => {
		const chart = charts.get(String(play.chart));
		if (!chart) return [];
		return [{ play, chart, own: own.get(String(play.chart)) }];
	});
}

function toFriendPlay({ play, chart, own }: ShownPlay, level: PublicLevel): FriendPlay {
	return {
		characteristic: chart.characteristic,
		difficulty: chart.difficulty,
		score: play.score,
		accuracy: play.accuracy,
		missCount: play.missCount,
		isBeingChecked: play.verification === 'waiting' || play.verification === 'postponed',
		receivedAt: play.receivedAt.toDate().toISOString(),
		ownAccuracy: own?.accuracy,
		beatsYou: isBetter({ play, chart, own }),
		level
	};
}

function withLevels(shown: ShownPlay[], levels: Map<string, PublicLevel>): FriendPlay[] {
	return shown.flatMap((entry) => {
		const level = levels.get(idOf(entry.chart.level));
		if (!level) return [];
		return [toFriendPlay(entry, level)];
	});
}

function levelIdsOf(shown: ShownPlay[]): string[] {
	return [...new Set(shown.map(({ chart }) => idOf(chart.level)))];
}

export class HeadsetFriends {
	constructor(
		private readonly surreal: Surreal,
		private readonly friends: Friends,
		private readonly origin: string
	) {}

	async list(userId: string): Promise<HeadsetFriendList> {
		const { friends, received } = await this.friends.lists(userId);
		const plays = await this.boardPlays(friends.map(({ id }) => userRecord(id)));
		const comparison = await this.compare(userId, plays);
		const shown = shownPlays(plays, comparison);
		const byFriend = Map.groupBy(shown, ({ play }) => idOf(play.user));
		const latest = [...byFriend.values()].flatMap((entries) => entries.slice(0, playsInList));
		const levels = await publicLevelsOf(this.surreal, levelIdsOf(latest), this.origin);
		return {
			friends: friends.map((friend) => {
				const entries = byFriend.get(friend.id) || [];
				return {
					...friend,
					plays: withLevels(entries.slice(0, playsInList), levels),
					beatCount: entries.filter(isBetter).length
				};
			}),
			requests: received
		};
	}

	async recentPlays(userId: string, friendId: string): Promise<FriendRecentPlays> {
		if ((await this.friends.relation(userId, friendId)) !== 'friends') {
			throw new RequestError(404, 'You are not friends.');
		}
		const plays = await this.boardPlays([userRecord(friendId)]);
		const shown = shownPlays(plays, await this.compare(userId, plays));
		const latest = shown.slice(0, playsOfFriend);
		const better = shown.filter(isBetter).slice(0, playsOfFriend);
		const ids = levelIdsOf([...latest, ...better]);
		const levels = await publicLevelsOf(this.surreal, ids, this.origin);
		return { plays: withLevels(latest, levels), beatYou: withLevels(better, levels) };
	}

	/** Among the players that the search of the rankings finds. */
	async findPlayers(userId: string, name: string): Promise<FoundPlayer[]> {
		const wanted = name.trim().slice(0, nameLength).toLowerCase();
		if (wanted === '') return [];
		const hidden = [userRecord(userId), ...(await blockedRecords(this.surreal, userId))];
		const query = new BoundQuery(
			`SELECT record::id(user) AS id, user.name AS name, groove FROM rankingPlayer
				WHERE ${shownPlayer}`
		);
		query.append(surql` AND user NOT IN ${hidden}
			AND string::lowercase(user.name) CONTAINS ${wanted}
			ORDER BY groove DESC LIMIT ${foundPlayers}`);
		const found = await queryRows<Person>(this.surreal, query);
		return Promise.all(
			found.map(async ({ id, name }) => ({
				id,
				name,
				relation: await this.friends.relation(userId, id)
			}))
		);
	}

	/** The plays of these players that are on leaderboards, newest first. */
	private async boardPlays(users: RecordId[]): Promise<PlayRow[]> {
		if (users.length === 0) return [];
		return queryRows<PlayRow>(
			this.surreal,
			surql`SELECT chart, user, score, accuracy, missCount, verification, receivedAt FROM play
				WHERE user IN ${users} AND isBest = true AND user.suspended != true
				ORDER BY receivedAt DESC`
		);
	}

	/**
	 * The charts of the plays that are still on the site, and the viewer's own places on them. Only those of
	 * two sabers, which are all the mod starts.
	 */
	private async compare(userId: string, plays: PlayRow[]): Promise<Comparison> {
		const records = new Map(plays.map(({ chart }) => [String(chart), chart]));
		if (records.size === 0) return { charts: new Map(), own: new Map() };
		const charts = await queryRows<ChartName>(
			this.surreal,
			new BoundQuery('SELECT id, level, characteristic, difficulty FROM ')
				.append(surql`${[...records.values()]}`)
				.append(` WHERE characteristic = 'Standard' AND ${isOnSite}`)
		);
		const own = await this.boardPlays([userRecord(userId)]);
		return {
			charts: new Map(charts.map((chart) => [String(chart.id), chart])),
			own: new Map(own.map((play) => [String(play.chart), play]))
		};
	}
}
