/** Level rows as the server reads them, and what of them goes to visitors. */
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import type { LevelCard } from '#lib/shared/catalogue.ts';
import type { SongRights } from './levelInput';

export interface LevelRow extends Omit<LevelCard, 'coverAddress'>, SongRights {
	songHash: string;
	coverHash?: string;
	ownerSuspended: boolean;
	description: string;
	versionNumber: number;
	archiveHash: string;
	archiveSize: number;
	filesPurged: boolean;
	createdAt: unknown;
	publishedAt?: unknown;
	beatsPerMinute: number;
	environmentName: string;
	remixAllowed?: boolean;
	remixOf?: RecordId;
}

const levelId = /^[a-z0-9]{8,40}$/;

export function levelRecord(id: string): RecordId {
	return new RecordId('level', id);
}

export function userRecord(id: string): RecordId {
	return new RecordId('user', id);
}

/** `moreFields` is SurrealQL, beginning with a comma, and never comes from visitors. */
export function selectLevels(moreFields = ''): BoundQuery {
	return new BoundQuery(`SELECT *, record::id(id) AS id, record::id(owner) AS ownerId,
		owner.name AS ownerName, owner.suspended = true AS ownerSuspended${moreFields} FROM level`);
}

/** Finds a level in any state; the caller decides who may see it. */
export async function findLevel(database: Queryable, id: string): Promise<LevelRow | undefined> {
	if (!levelId.test(id)) return undefined;
	const query = surql`SELECT *, record::id(id) AS id, record::id(owner) AS ownerId,
		owner.name AS ownerName, owner.suspended = true AS ownerSuspended
		FROM ${levelRecord(id)}`;
	return queryFirst<LevelRow>(database, query);
}

/** Whether anyone with the address may see it. */
export function isAccessible(level: LevelRow): boolean {
	if (level.takenDown || level.filesPurged || level.ownerSuspended) return false;
	return level.moderation === 'visible' && level.visibility !== 'draft';
}

/** Only published covers are at the address that anyone may load and Cloudflare keeps. */
function coverAddressOf(level: LevelRow): string {
	if (!level.coverHash || level.filesPurged) return '';
	if (isAccessible(level)) return `/api/files/${level.coverHash}.jpg`;
	return `/api/levels/${level.id}/cover?version=${level.versionNumber}`;
}

export function toCard(level: LevelRow): LevelCard {
	return {
		id: level.id,
		title: level.title,
		ownerId: level.ownerId,
		ownerName: level.ownerName,
		songName: level.songName,
		songAuthorName: level.songAuthorName,
		levelAuthorName: level.levelAuthorName,
		durationSeconds: level.durationSeconds,
		difficulties: level.difficulties,
		tags: level.tags,
		downloadCount: level.downloadCount,
		upCount: level.upCount,
		downCount: level.downCount,
		visibility: level.visibility,
		moderation: level.moderation,
		takenDown: level.takenDown,
		aiGenerated: level.aiGenerated,
		coverAddress: coverAddressOf(level)
	};
}

/** Newest first. `onlyPublic` does not check whether the owner is suspended; that is up to the caller. */
export async function listLevelsOfOwner(
	database: Queryable,
	ownerId: string,
	onlyPublic: boolean
): Promise<LevelCard[]> {
	const query = selectLevels().append(surql` WHERE owner = ${userRecord(ownerId)}`);
	if (onlyPublic) {
		query.append(
			surql` AND visibility = 'public' AND moderation = 'visible' AND takenDown = false AND filesPurged = false`
		);
	}
	query.append(surql` ORDER BY createdAt DESC`);
	const levels = await queryRows<LevelRow>(database, query);
	return levels.map(toCard);
}
