import { surql } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { selectLevels, toCard, type LevelRow } from '#lib/server/levels/levelRecords.ts';
import type { LevelCard } from '#lib/shared/catalogue.ts';

const mostShown = 50;

/** Levels in any state by the words of their page; the newest ones without a search. */
export async function findAnyLevels(database: Queryable, search: string): Promise<LevelCard[]> {
	const text = search.trim().slice(0, 200);
	const query = selectLevels();
	if (text) query.append(surql` WHERE searchText @@ ${text}`);
	query.append(surql` ORDER BY createdAt DESC LIMIT ${mostShown}`);
	const levels = await queryRows<LevelRow>(database, query);
	return levels.map(toCard);
}
