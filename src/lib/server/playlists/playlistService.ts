/**
 * Making and changing playlists. Every change names the owner, so nobody changes somebody else's; a playlist
 * that is not theirs gets the same answer as one that does not exist.
 */
import { BoundQuery, surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, retryOnConflict } from '#lib/server/db/client.ts';
import { findLevel, levelRecord, toCard, userRecord } from '#lib/server/levels/levelRecords.ts';
import { textCondition } from '#lib/server/levels/search.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import {
	movedBy,
	playlistLimits,
	type PlaylistCard,
	type PlaylistChoice,
	type PlaylistEntry
} from '#lib/shared/playlists.ts';
import type { PlaylistDetails } from './playlistInput';
import {
	findPlaylist,
	playlistRecord,
	readLevels,
	selectPlaylists,
	showsLevel,
	toPlaylistCards,
	type PlaylistRow
} from './playlistRecords';

export interface PlaylistSearch {
	text: string;
	page: number;
}

export interface PlaylistPage {
	playlists: PlaylistCard[];
	page: number;
	pageCount: number;
}

const listed = `visibility = 'public' AND moderation = 'visible' AND owner.suspended != true
	AND array::len(levels) > 0`;

export function parsePlaylistSearch(parameters: URLSearchParams): PlaylistSearch {
	const text = (parameters.get('q') || '').trim().slice(0, 200);
	const page = Math.min(1000, Math.max(1, Math.floor(Number(parameters.get('page')) || 1)));
	return { text, page };
}

function newPlaylistId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

function detailFields(details: PlaylistDetails) {
	const searchText = `${details.title} ${details.description}`;
	return { ...details, searchText, updatedAt: new Date() };
}

export class PlaylistService {
	constructor(private readonly surreal: Surreal) {}

	async create(owner: SessionUser, details: PlaylistDetails): Promise<string> {
		const playlists = await this.ownedIds(owner.id);
		if (playlists.length >= playlistLimits.perAccount) {
			const limit = playlistLimits.perAccount;
			throw new RequestError(409, `You can have up to ${limit} playlists.`);
		}
		const id = newPlaylistId();
		const content = { ...detailFields(details), owner: userRecord(owner.id) };
		await this.surreal.query(surql`CREATE ${playlistRecord(id)} CONTENT ${content}`);
		return id;
	}

	async change(owner: SessionUser, id: string, details: PlaylistDetails): Promise<void> {
		await this.owned(owner, id);
		const record = playlistRecord(id);
		await this.surreal.query(surql`UPDATE ${record} MERGE ${detailFields(details)}`);
	}

	async delete(owner: SessionUser, id: string): Promise<void> {
		await this.owned(owner, id);
		await this.deleteRecords(id);
	}

	async addLevel(owner: SessionUser, id: string, levelId: string): Promise<void> {
		const playlist = await this.owned(owner, id);
		const level = await findLevel(this.surreal, levelId);
		if (!level || !showsLevel('unlisted', level)) {
			throw new RequestError(404, 'There is no such level.');
		}
		if (!showsLevel(playlist.visibility, level)) {
			throw new RequestError(409, 'A level shared by link cannot be in a playlist for everyone.');
		}
		if (playlist.levelIds.includes(level.id)) return;
		if (playlist.levelIds.length >= playlistLimits.levels) {
			const limit = playlistLimits.levels;
			throw new RequestError(409, `A playlist holds up to ${limit} levels.`);
		}
		await this.changeLevels(
			surql`UPDATE ${playlistRecord(id)} SET levels = array::union(levels, [${levelRecord(level.id)}]),
				updatedAt = time::now() WHERE array::len(levels) < ${playlistLimits.levels}`
		);
	}

	async removeLevel(owner: SessionUser, id: string, levelId: string): Promise<void> {
		await this.owned(owner, id);
		await this.changeLevels(
			surql`UPDATE ${playlistRecord(id)} SET levels = array::complement(levels, [${levelRecord(levelId)}]),
				updatedAt = time::now()`
		);
	}

	/** By `offset` places, earlier if it is negative. */
	async moveLevel(owner: SessionUser, id: string, levelId: string, offset: number): Promise<void> {
		const { levelIds } = await this.owned(owner, id);
		const moved = movedBy(levelIds, levelIds.indexOf(levelId), offset);
		const before = levelIds.map(levelRecord);
		const after = moved.map(levelRecord);
		await this.changeLevels(
			surql`UPDATE ${playlistRecord(id)} SET levels = ${after}, updatedAt = time::now()
				WHERE levels = ${before}`
		);
	}

	/** The levels in their order. Those not to be shown are left out, or without their level for the owner. */
	async entries(playlist: PlaylistRow, viewer: SessionUser | undefined): Promise<PlaylistEntry[]> {
		const levels = await readLevels(this.surreal, playlist.levelIds);
		const entries = playlist.levelIds.map((levelId): PlaylistEntry => {
			const level = levels.get(levelId);
			if (!level || !showsLevel(playlist.visibility, level)) return { levelId };
			return { levelId, level: toCard(level) };
		});
		if (viewer?.id === playlist.ownerId) return entries;
		return entries.filter((entry) => entry.level);
	}

	/** The account's own, without removed ones, the last changed first. */
	async listOwn(ownerId: string): Promise<PlaylistCard[]> {
		return toPlaylistCards(this.surreal, await this.ownRows(ownerId));
	}

	/** For the dialog that adds a level. */
	async choices(ownerId: string, levelId: string): Promise<PlaylistChoice[]> {
		const playlists = await this.ownRows(ownerId);
		return playlists.map(({ id, title, levelIds }) => ({
			id,
			title,
			levelCount: levelIds.length,
			contains: levelIds.includes(levelId)
		}));
	}

	/** The public ones of a player, for their profile. */
	async listPublicOf(ownerId: string): Promise<PlaylistCard[]> {
		const query = selectPlaylists()
			.append(new BoundQuery(` WHERE ${listed}`))
			.append(surql` AND owner = ${userRecord(ownerId)} ORDER BY updatedAt DESC`);
		const rows = await queryRows<PlaylistRow>(this.surreal, query);
		return this.cardsWithLevels(rows);
	}

	async search({ text, page }: PlaylistSearch): Promise<PlaylistPage> {
		const condition = new BoundQuery(` WHERE ${listed}`);
		if (text) condition.append(await textCondition(this.surreal, text));
		const pageCount = Math.max(
			1,
			Math.ceil((await this.count(condition)) / playlistLimits.perPage)
		);
		const shownPage = Math.min(page, pageCount);
		const start = (shownPage - 1) * playlistLimits.perPage;
		const query = selectPlaylists()
			.append(condition)
			// Without the id, playlists changed at once could show up on two pages
			.append(new BoundQuery(' ORDER BY updatedAt DESC, id'))
			.append(surql` LIMIT ${playlistLimits.perPage} START ${start}`);
		const rows = await queryRows<PlaylistRow>(this.surreal, query);
		return { playlists: await this.cardsWithLevels(rows), page: shownPage, pageCount };
	}

	/** For the deletion of an account. */
	async removeAllOf(userId: string): Promise<void> {
		const user = userRecord(userId);
		for (const id of await this.ownedIds(userId)) {
			await this.deleteRecords(id);
		}
		await this.surreal.query(surql`DELETE headsetPlaylist WHERE owner = ${user}`);
		await this.surreal.query(
			surql`UPDATE playlistReport SET reporter = NONE, contactAddress = NONE WHERE reporter = ${user}`
		);
	}

	/** Lists leave out what has nothing left to show. */
	private async cardsWithLevels(rows: PlaylistRow[]): Promise<PlaylistCard[]> {
		const cards = await toPlaylistCards(this.surreal, rows);
		return cards.filter((card) => card.levelCount > 0);
	}

	private async owned(owner: SessionUser, id: string): Promise<PlaylistRow> {
		const playlist = await findPlaylist(this.surreal, id);
		if (!playlist || playlist.ownerId !== owner.id) {
			throw new RequestError(404, 'There is no such playlist among yours.');
		}
		if (playlist.moderation === 'removed') {
			throw new RequestError(403, 'This playlist was removed by a moderator.');
		}
		return playlist;
	}

	private async ownRows(ownerId: string): Promise<PlaylistRow[]> {
		const query = selectPlaylists().append(
			surql` WHERE owner = ${userRecord(ownerId)} AND moderation != 'removed' ORDER BY updatedAt DESC`
		);
		return queryRows<PlaylistRow>(this.surreal, query);
	}

	private async ownedIds(ownerId: string): Promise<string[]> {
		return queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM playlist WHERE owner = ${userRecord(ownerId)}`
		);
	}

	private async count(condition: BoundQuery): Promise<number> {
		const query = new BoundQuery('SELECT count() AS total FROM playlist')
			.append(condition)
			.append(new BoundQuery(' GROUP ALL'));
		const counted = await queryFirst<{ total: number }>(this.surreal, query);
		if (!counted) return 0;
		return counted.total;
	}

	private async changeLevels(change: BoundQuery): Promise<void> {
		await retryOnConflict(async () => {
			await this.surreal.query(change);
		});
	}

	private async deleteRecords(id: string): Promise<void> {
		const record = playlistRecord(id);
		await this.surreal.query(surql`DELETE headsetPlaylist WHERE playlist = ${record}`);
		await this.surreal.query(settleReports('playlist', record, { outcome: 'deleted' }));
		await this.surreal.query(surql`DELETE ${record}`);
	}
}
