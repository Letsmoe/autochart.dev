/** Playlist rows, who may see them, and which of their levels show. */
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import {
	isAccessible,
	levelRecord,
	selectLevels,
	toCard,
	type LevelRow
} from '#lib/server/levels/levelRecords.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { concernsThemselves } from '#lib/shared/permissions.ts';
import type { PlaylistCard, PlaylistVisibility } from '#lib/shared/playlists.ts';

export interface PlaylistRow {
	id: string;
	ownerId: string;
	ownerName: string;
	ownerSuspended: boolean;
	title: string;
	description: string;
	visibility: PlaylistVisibility;
	moderation: ModerationState;
	/** In their order. */
	levelIds: string[];
}

const playlistId = /^[a-z0-9]{8,40}$/;
const coversShown = 4;

export function playlistRecord(id: string): RecordId {
	return new RecordId('playlist', id);
}

export function selectPlaylists(): BoundQuery {
	return new BoundQuery(`SELECT title, description, visibility, moderation, updatedAt,
		record::id(id) AS id, record::id(owner) AS ownerId, owner.name AS ownerName,
		owner.suspended = true AS ownerSuspended, levels.map(|$level| record::id($level)) AS levelIds
		FROM playlist`);
}

export async function findPlaylist(
	database: Queryable,
	id: string
): Promise<PlaylistRow | undefined> {
	if (!playlistId.test(id)) return undefined;
	const query = selectPlaylists().append(surql` WHERE id = ${playlistRecord(id)}`);
	return queryFirst<PlaylistRow>(database, query);
}

/** A moderator's rights do not open their own removed playlists. */
function seesAsStaff(playlist: PlaylistRow, user: SessionUser | undefined): boolean {
	if (concernsThemselves(user, playlist.ownerId)) return false;
	return may(user, 'playlists') || may(user, 'reports');
}

/** Private and hidden ones are the owner's; removed ones are left to staff. */
export function canViewPlaylist(playlist: PlaylistRow, user: SessionUser | undefined): boolean {
	if (seesAsStaff(playlist, user)) return true;
	if (playlist.moderation === 'removed' || playlist.ownerSuspended) return false;
	if (user?.id === playlist.ownerId) return true;
	return playlist.moderation === 'visible' && playlist.visibility !== 'private';
}

/** Levels shared by link would be listed by a playlist for everyone. */
export function showsLevel(visibility: PlaylistVisibility, level: LevelRow): boolean {
	if (!isAccessible(level)) return false;
	return visibility !== 'public' || level.visibility === 'public';
}

/** By id; those that are gone are missing. */
export async function readLevels(
	database: Queryable,
	ids: string[]
): Promise<Map<string, LevelRow>> {
	if (ids.length === 0) return new Map();
	const records = [...new Set(ids)].map(levelRecord);
	const query = selectLevels().append(surql` WHERE id IN ${records}`);
	const levels = await queryRows<LevelRow>(database, query);
	return new Map(levels.map((level) => [level.id, level]));
}

export function shownLevels(playlist: PlaylistRow, levels: Map<string, LevelRow>): LevelRow[] {
	return playlist.levelIds.flatMap((id) => {
		const level = levels.get(id);
		if (!level || !showsLevel(playlist.visibility, level)) return [];
		return [level];
	});
}

function toPlaylistCard(playlist: PlaylistRow, levels: Map<string, LevelRow>): PlaylistCard {
	const { id, title, description, ownerId, ownerName, visibility, moderation } = playlist;
	const shown = shownLevels(playlist, levels);
	return {
		id,
		title,
		description,
		ownerId,
		ownerName,
		visibility,
		moderation,
		levelCount: shown.length,
		covers: shown.slice(0, coversShown).map((level) => {
			const { coverAddress } = toCard(level);
			return { id: level.id, coverAddress };
		})
	};
}

export async function toPlaylistCards(
	database: Queryable,
	playlists: PlaylistRow[]
): Promise<PlaylistCard[]> {
	const ids = playlists.flatMap((playlist) => playlist.levelIds);
	const levels = await readLevels(database, ids);
	return playlists.map((playlist) => toPlaylistCard(playlist, levels));
}
