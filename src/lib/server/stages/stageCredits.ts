/** Who made the shared stages a level uses. The level holds the elements, so unsharing changes nothing. */
import { surql, type RecordId } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import { levelRecord, userRecord } from '#lib/server/levels/levelRecords.ts';
import { stageRecord } from './stageRecords';

export interface StageMaker {
	id: string;
	name: string;
}

/**
 * The makers of the stages with these ids, without the level's own owner; nothing if there is none. While one
 * of the stages is deleted, those named before stay.
 */
export async function findStageMakers(
	database: Queryable,
	stageIds: string[],
	ownerId: string,
	levelId?: string
): Promise<RecordId[] | undefined> {
	if (stageIds.length === 0) return undefined;
	const found = await queryRows<RecordId>(
		database,
		surql`SELECT VALUE owner FROM ${stageIds.map(stageRecord)}`
	);
	let makers = found;
	if (levelId && found.length < stageIds.length) {
		makers = [...found, ...(await namedBefore(database, levelId))];
	}
	const byText = new Map(makers.map((maker) => [String(maker), maker]));
	byText.delete(String(userRecord(ownerId)));
	if (byText.size === 0) return undefined;
	return [...byText.values()];
}

async function namedBefore(database: Queryable, levelId: string): Promise<RecordId[]> {
	const lists = await queryRows<RecordId[] | undefined>(
		database,
		surql`SELECT VALUE stageMakers FROM ${levelRecord(levelId)}`
	);
	return lists[0] || [];
}

/** As the level's page names them to this visitor. */
export async function readStageMakers(
	database: Queryable,
	levelId: string,
	viewerId: string | undefined
): Promise<StageMaker[]> {
	const makers = await namedBefore(database, levelId);
	if (makers.length === 0) return [];
	let blocked: RecordId[] = [];
	if (viewerId) blocked = await blockedRecords(database, viewerId);
	const hidden = new Set(blocked.map(String));
	const shown = makers.filter((maker) => !hidden.has(String(maker)));
	return queryRows<StageMaker>(
		database,
		surql`SELECT record::id(id) AS id, name FROM ${shown} WHERE suspended != true`
	);
}
