/** Reads leaderboards. Places, totals and what is shown are already stored, see `standings.ts`. */
import { BoundQuery, surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { friendRecords } from '#lib/server/friends/friendRecords.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import {
	placesPerPage,
	type BoardScope,
	type ChartBoard,
	type ChartPlace,
	type PlayerBoard,
	type PlayerPlace
} from '#lib/shared/rankings/boards.ts';
import { consentVersion } from '#lib/shared/rankings/consent.ts';
import {
	isOnSite,
	playerRecord,
	playRecord,
	shownPlayer,
	type ChartRow,
	type PlayerRow,
	type PlayRow
} from './rankingRecords';

export interface BoardRequest {
	scope: BoardScope;
	/** Counted from 0. */
	page: number;
	viewerId?: string;
}

export interface PlayerBoardRequest extends BoardRequest {
	/** Part of a name; empty for everybody. */
	search?: string;
}

export interface ChartStars {
	characteristic: string;
	difficulty: string;
	stars: number;
	isRanked: boolean;
}

export interface WatchablePlay {
	recording: string;
	playerId: string;
}

type NamedPlay = PlayRow & { playerName: string; hasReplay: boolean; country?: string };
type NamedPlayer = PlayerRow & { playerName: string };

/** Only players who agreed to the current text know that others can watch them. */
export const isWatchable = `(recording != NONE
	AND type::record('rankingPlayer', record::id(user)).consentVersion = ${consentVersion})`;
const playFields = `*, user.name AS playerName, ${isWatchable} AS hasReplay,
	type::record('rankingPlayer', record::id(user)).country AS country`;
const shownPlay = 'isBest = true AND user.suspended != true';

function toChartPlace(play: NamedPlay, place: number): ChartPlace {
	return {
		place,
		playId: idOf(play.id),
		playerId: idOf(play.user),
		playerName: play.playerName,
		country: play.country,
		score: play.score,
		accuracy: play.accuracy,
		missCount: play.missCount,
		groove: play.groove,
		hasReplay: play.hasReplay,
		isBeingChecked: play.verification === 'waiting' || play.verification === 'postponed',
		receivedAt: play.receivedAt.toDate().toISOString()
	};
}

function placeChangeOf({ pastPlaces }: NamedPlayer, place: number, scope: BoardScope) {
	if (scope !== 'everyone' || pastPlaces.length === 0) return undefined;
	return pastPlaces[0] - place;
}

function toPlayerPlace(player: NamedPlayer, place: number, scope: BoardScope): PlayerPlace {
	const { playerName, country, groove, countingPlays, playCount, averageAccuracy } = player;
	return {
		place,
		placeChange: placeChangeOf(player, place, scope),
		playerId: idOf(player.user),
		playerName,
		country,
		groove,
		countingPlays,
		playCount,
		averageAccuracy
	};
}

export class Boards {
	constructor(private readonly surreal: Surreal) {}

	/** Of the version of a level that is on the site now. */
	async starsOf(levelId: string): Promise<ChartStars[]> {
		return queryRows<ChartStars>(
			this.surreal,
			surql`SELECT characteristic, difficulty, stars, isRanked FROM chart
				WHERE level = ${levelRecord(levelId)} AND `.append(new BoundQuery(isOnSite))
		);
	}

	async chartBoard(
		levelId: string,
		characteristic: string,
		difficulty: string,
		request: BoardRequest
	): Promise<ChartBoard | undefined> {
		const chart = await queryFirst<ChartRow>(
			this.surreal,
			surql`SELECT * FROM chart WHERE level = ${levelRecord(levelId)}
				AND characteristic = ${characteristic} AND difficulty = ${difficulty} AND `.append(
				new BoundQuery(isOnSite)
			)
		);
		if (!chart) return undefined;
		const plays = await this.playsOf(chart, request);
		const first = request.page * placesPerPage + 1;
		return {
			stars: chart.stars,
			playerCount: chart.playerCount,
			isRanked: chart.isRanked,
			isBeingChecked: chart.verification === 'waiting' || chart.verification === 'postponed',
			places: plays.slice(0, placesPerPage).map((play, index) => toChartPlace(play, first + index)),
			own: await this.ownPlay(chart, request),
			hasMore: plays.length > placesPerPage
		};
	}

	async playerBoard(request: PlayerBoardRequest): Promise<PlayerBoard> {
		const { page, scope, search } = request;
		const query = new BoundQuery(
			`SELECT *, user.name AS playerName FROM rankingPlayer WHERE ${shownPlayer}`
		);
		query.append(await this.scopeCondition(request, 'country'));
		if (search) {
			query.append(surql` AND string::lowercase(user.name) CONTAINS ${search.toLowerCase()}`);
		}
		query.append(surql` ORDER BY groove DESC, consentedAt ASC
			LIMIT ${placesPerPage + 1} START ${page * placesPerPage}`);
		const players = await queryRows<NamedPlayer>(this.surreal, query);
		const shown = players.slice(0, placesPerPage);
		let places = shown.map((player, index) =>
			toPlayerPlace(player, page * placesPerPage + index + 1, scope)
		);
		if (search) places = await Promise.all(shown.map((player) => this.placed(player, request)));
		return {
			places,
			own: await this.ownTotal(request),
			hasMore: players.length > placesPerPage
		};
	}

	/** The place of one player among everybody, for the profile. */
	async standingOf(userId: string): Promise<PlayerPlace | undefined> {
		return this.ownTotal({ scope: 'everyone', page: 0, viewerId: userId });
	}

	/** The recording of a play and who played it, if it is on a board and may be watched. */
	async watchableRecording(playId: string): Promise<WatchablePlay | undefined> {
		const play = await queryFirst<Pick<PlayRow, 'chart' | 'recording' | 'user'>>(
			this.surreal,
			surql`SELECT chart, recording, user FROM ${playRecord(playId)} WHERE `.append(
				new BoundQuery(`${shownPlay} AND ${isWatchable}`)
			)
		);
		if (!play) return undefined;
		const chart = await queryFirst(
			this.surreal,
			surql`SELECT id FROM ${play.chart} WHERE `.append(new BoundQuery(isOnSite))
		);
		if (!chart || play.recording === undefined) return undefined;
		return { recording: play.recording, playerId: idOf(play.user) };
	}

	private async playsOf(chart: ChartRow, request: BoardRequest): Promise<NamedPlay[]> {
		const query = new BoundQuery(`SELECT ${playFields} FROM play WHERE ${shownPlay}`);
		query.append(surql` AND chart = ${chart.id}`);
		query.append(await this.scopeCondition(request, playerCountry));
		query.append(surql` ORDER BY score DESC, receivedAt ASC
			LIMIT ${placesPerPage + 1} START ${request.page * placesPerPage}`);
		return queryRows<NamedPlay>(this.surreal, query);
	}

	private async ownPlay(chart: ChartRow, request: BoardRequest): Promise<ChartPlace | undefined> {
		if (request.viewerId === undefined) return undefined;
		const own = await queryFirst<NamedPlay>(
			this.surreal,
			new BoundQuery(`SELECT ${playFields} FROM play WHERE ${shownPlay}`).append(
				surql` AND chart = ${chart.id} AND user = ${userRecord(request.viewerId)}`
			)
		);
		if (!own) return undefined;
		const query = new BoundQuery(`SELECT VALUE id FROM play WHERE ${shownPlay}`);
		query.append(surql` AND chart = ${chart.id} AND (score > ${own.score}
			OR (score = ${own.score} AND receivedAt < ${own.receivedAt}))`);
		query.append(await this.scopeCondition(request, playerCountry));
		const ahead = await queryRows(this.surreal, query);
		return toChartPlace(own, ahead.length + 1);
	}

	private async ownTotal(request: BoardRequest): Promise<PlayerPlace | undefined> {
		if (request.viewerId === undefined) return undefined;
		const own = await queryFirst<NamedPlayer>(
			this.surreal,
			surql`SELECT *, user.name AS playerName FROM ${playerRecord(request.viewerId)}
				WHERE excluded = false AND groove > 0`
		);
		if (!own) return undefined;
		return this.placed(own, request);
	}

	/** Counts who is ahead, for a player who is not read as part of the whole board. */
	private async placed(player: NamedPlayer, request: BoardRequest): Promise<PlayerPlace> {
		const query = new BoundQuery(`SELECT VALUE id FROM rankingPlayer WHERE ${shownPlayer}`);
		query.append(surql` AND groove > ${player.groove}`);
		query.append(await this.scopeCondition(request, 'country'));
		const ahead = await queryRows(this.surreal, query);
		return toPlayerPlace(player, ahead.length + 1, request.scope);
	}

	/** `countryField` is SurrealQL and never comes from visitors. */
	private async scopeCondition(
		{ scope, viewerId }: BoardRequest,
		countryField: string
	): Promise<BoundQuery> {
		if (scope === 'everyone') return new BoundQuery('');
		if (viewerId === undefined) return new BoundQuery(' AND false');
		if (scope === 'friends') {
			const friends: RecordId[] = await friendRecords(this.surreal, viewerId);
			return surql` AND user IN ${[...friends, userRecord(viewerId)]}`;
		}
		const viewer = await queryFirst<PlayerRow>(
			this.surreal,
			surql`SELECT country FROM ${playerRecord(viewerId)}`
		);
		if (viewer?.country === undefined) return new BoundQuery(' AND false');
		return new BoundQuery(` AND ${countryField} = `).append(surql`${viewer.country}`);
	}
}

const playerCountry = `type::record('rankingPlayer', record::id(user)).country`;
