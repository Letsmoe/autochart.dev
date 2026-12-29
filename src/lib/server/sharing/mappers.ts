import { surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import type { Person } from '#lib/shared/friends.ts';

/** Who made a published level with its owner and is named for it. */
export async function mappersOf(surreal: Surreal, levelId: string): Promise<Person[]> {
	const level = await queryFirst<{ mappers?: RecordId[] }>(
		surreal,
		surql`SELECT mappers FROM ${levelRecord(levelId)}`
	);
	if (!level?.mappers?.length) return [];
	return queryRows(
		surreal,
		surql`SELECT record::id(id) AS id, name FROM ${level.mappers} WHERE suspended != true`
	);
}
