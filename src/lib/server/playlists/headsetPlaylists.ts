/** Which playlists an account's headsets fetch. */
import { surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { toPublicLevel, type PublicLevel } from '#lib/server/levels/publicApi.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { playlistLimits } from '#lib/shared/playlists.ts';
import {
	canViewPlaylist,
	findPlaylist,
	playlistRecord,
	readLevels,
	selectPlaylists,
	shownLevels,
	type PlaylistRow
} from './playlistRecords';

/** The shape the mod reads. Fields may be added, but none changed or removed. */
export interface HeadsetPlaylist {
	id: string;
	title: string;
	description: string;
	owner: string;
	levels: PublicLevel[];
}

/** An account without the rights of staff, as its headset is. */
function headsetViewer(ownerId: string): SessionUser {
	return {
		id: ownerId,
		name: '',
		email: '',
		emailVerified: true,
		role: 'user',
		suspended: false
	};
}

export class HeadsetPlaylists {
	constructor(private readonly surreal: Surreal) {}

	async add(user: SessionUser, playlistId: string): Promise<void> {
		const playlist = await findPlaylist(this.surreal, playlistId);
		// Without the rights of staff: what only they see does not go to their headset
		if (!playlist || !canViewPlaylist(playlist, headsetViewer(user.id))) {
			throw new RequestError(404, 'There is no such playlist.');
		}
		await this.assertLinked(user.id);
		if (await this.has(user.id, playlist.id)) return;
		const sent = await this.visible(user.id);
		if (sent.length >= playlistLimits.onHeadset) {
			const limit = playlistLimits.onHeadset;
			throw new RequestError(409, `A headset holds up to ${limit} playlists.`);
		}
		const content = { owner: userRecord(user.id), playlist: playlistRecord(playlist.id) };
		await this.surreal.query(surql`CREATE headsetPlaylist CONTENT ${content}`);
	}

	async remove(userId: string, playlistId: string): Promise<void> {
		await this.surreal.query(
			surql`DELETE headsetPlaylist WHERE owner = ${userRecord(userId)}
				AND playlist = ${playlistRecord(playlistId)}`
		);
	}

	async has(userId: string, playlistId: string): Promise<boolean> {
		const found = await queryFirst(
			this.surreal,
			surql`SELECT id FROM headsetPlaylist WHERE owner = ${userRecord(userId)}
				AND playlist = ${playlistRecord(playlistId)}`
		);
		return found !== undefined;
	}

	/** In the order they were sent. */
	async list(userId: string, origin: string): Promise<HeadsetPlaylist[]> {
		const playlists = await this.visible(userId);
		const ids = playlists.flatMap((playlist) => playlist.levelIds);
		const levels = await readLevels(this.surreal, ids);
		return playlists.map((playlist) => ({
			id: playlist.id,
			title: playlist.title,
			description: playlist.description,
			owner: playlist.ownerName,
			levels: shownLevels(playlist, levels).map((level) => toPublicLevel(level, origin))
		}));
	}

	/** Those sent that the account may still see. */
	private async visible(userId: string): Promise<PlaylistRow[]> {
		const sent = await queryRows<{ playlistId: string }>(
			this.surreal,
			surql`SELECT record::id(playlist) AS playlistId, addedAt FROM headsetPlaylist
				WHERE owner = ${userRecord(userId)} ORDER BY addedAt`
		);
		if (sent.length === 0) return [];
		const records = sent.map((row) => playlistRecord(row.playlistId));
		const query = selectPlaylists().append(surql` WHERE id IN ${records}`);
		const rows = await queryRows<PlaylistRow>(this.surreal, query);
		const viewer = headsetViewer(userId);
		const byId = new Map(rows.map((row) => [row.id, row]));
		return sent.flatMap((entry) => {
			const playlist = byId.get(entry.playlistId);
			if (!playlist || !canViewPlaylist(playlist, viewer)) return [];
			return [playlist];
		});
	}

	private async assertLinked(userId: string): Promise<void> {
		const headset = await queryFirst(
			this.surreal,
			surql`SELECT id FROM headset WHERE owner = ${userRecord(userId)} LIMIT 1`
		);
		if (!headset) throw new RequestError(409, 'Link a headset first.');
	}
}
