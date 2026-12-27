import { surql, type RecordId } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';

/** The accounts somebody is friends with. */
export async function friendRecords(database: Queryable, userId: string): Promise<RecordId[]> {
	const user = userRecord(userId);
	const asked = await queryRows<RecordId>(
		database,
		surql`SELECT VALUE addressee FROM friendship WHERE requester = ${user} AND state = 'friends'`
	);
	const answered = await queryRows<RecordId>(
		database,
		surql`SELECT VALUE requester FROM friendship WHERE addressee = ${user} AND state = 'friends'`
	);
	return [...asked, ...answered];
}

/** Everybody somebody has blocked or is blocked by. */
export async function blockedRecords(database: Queryable, userId: string): Promise<RecordId[]> {
	const user = userRecord(userId);
	const blocked = await queryRows<RecordId>(
		database,
		surql`SELECT VALUE blocked FROM playerBlock WHERE blocker = ${user}`
	);
	const blockers = await queryRows<RecordId>(
		database,
		surql`SELECT VALUE blocker FROM playerBlock WHERE blocked = ${user}`
	);
	return [...blocked, ...blockers];
}
