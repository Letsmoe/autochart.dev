import { BoundQuery, surql } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';

/** Wider than `listable`: an unlisted level is open to whoever has its address. */
const accessible = `moderation = 'visible' AND visibility != 'draft' AND takenDown = false
	AND filesPurged = false AND owner.suspended != true`;

async function accessibleLevels(database: Queryable, fileCondition: BoundQuery): Promise<string[]> {
	const query = surql`SELECT VALUE record::id(id) FROM level WHERE `.append(fileCondition);
	return queryRows<string>(database, query.append(new BoundQuery(` AND ${accessible}`)));
}

/** The levels anyone may see that currently consist of this archive. */
export async function levelsPublishing(
	database: Queryable,
	archiveHash: string
): Promise<string[]> {
	return accessibleLevels(database, surql`archiveHash = ${archiveHash}`);
}

export async function isPublishedCover(database: Queryable, coverHash: string): Promise<boolean> {
	const levelIds = await accessibleLevels(database, surql`coverHash = ${coverHash}`);
	return levelIds.length > 0;
}
