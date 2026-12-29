/** Levels in progress that others may watch, as they are in the database. */
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import { isOpenLevelId, type Audience } from '#lib/shared/openLevels.ts';
import type { SongLicenceId } from '#lib/shared/songLicences.ts';
import { progressRecordOf } from './sharedRecords';

export interface OpenLevelRow {
	id: string;
	/** Of the level in progress; missing once that was deleted. */
	levelId?: string;
	ownerId: string;
	ownerName: string;
	ownerSuspended: boolean;
	audience: Audience;
	title: string;
	songAuthorName: string;
	/** The song that the owner stated the rights for. */
	songHash?: string;
	/** The song that the level has now. */
	currentSongHash?: string;
	songLicence: SongLicenceId | '';
	songSource: string;
	moderation: ModerationState;
	takenDown: boolean;
	publishedId?: string;
}

const fields = `record::id(id) AS id, IF level != NONE { record::id(level) } AS levelId,
	record::id(owner) AS ownerId, owner.name OR '' AS ownerName, owner.suspended = true AS ownerSuspended,
	audience, level.songName OR 'A finished level' AS title, level.songAuthorName OR '' AS songAuthorName,
	songHash, level.songHash AS currentSongHash, songLicence, songSource, moderation, takenDown,
	IF publishedLevel != NONE { record::id(publishedLevel) } AS publishedId`;

/** SurrealQL for what `isWatchable` checks. */
export const watchable = `audience != 'nobody' AND moderation = 'visible' AND takenDown = false
	AND owner.suspended != true AND songHash != NONE AND level.songHash = songHash`;

export function openLevelRecord(id: string): RecordId {
	if (!isOpenLevelId(id)) throw new RequestError(404, 'There is no such level.');
	return new RecordId('openLevel', id);
}

/** Whether whoever has the address may watch, as far as the records tell. */
export function isWatchable(level: OpenLevelRow): boolean {
	if (level.moderation !== 'visible' || level.takenDown) return false;
	if (level.audience === 'nobody' || level.ownerSuspended) return false;
	return level.songHash !== undefined && level.songHash === level.currentSongHash;
}

export async function findOpenLevel(
	database: Queryable,
	id: string
): Promise<OpenLevelRow | undefined> {
	if (!isOpenLevelId(id)) return undefined;
	const query = new BoundQuery(`SELECT ${fields} FROM `).append(surql`${openLevelRecord(id)}`);
	return queryFirst<OpenLevelRow>(database, query);
}

/** Of a level in progress, if it was ever open. */
export async function findOpenLevelOf(
	database: Queryable,
	progressId: string
): Promise<OpenLevelRow | undefined> {
	const query = new BoundQuery(`SELECT ${fields} FROM openLevel WHERE level = `);
	return queryFirst<OpenLevelRow>(database, query.append(surql`${progressRecordOf(progressId)}`));
}

export async function findAllOpen(database: Queryable): Promise<OpenLevelRow[]> {
	return queryRows<OpenLevelRow>(
		database,
		new BoundQuery(`SELECT ${fields} FROM openLevel WHERE audience IN ['link', 'everybody']`)
	);
}
