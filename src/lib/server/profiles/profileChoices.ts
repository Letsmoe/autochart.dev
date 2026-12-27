/** The level and saber a profile shows, as far as everyone may see them. */
import { BoundQuery, surql } from 'surrealdb';
import type { SaberChoice } from '#lib/elements/levelData.ts';
import { isOwnSaber, ownSabers } from '#lib/sabers/ownSabers.ts';
import { queryFirst, type Queryable } from '#lib/server/db/client.ts';
import {
	levelRecord,
	selectLevels,
	toCard,
	type LevelRow
} from '#lib/server/levels/levelRecords.ts';
import { listable } from '#lib/server/levels/search.ts';
import { findSaber, isSaberAccessible } from '#lib/server/sabers/saberRecords.ts';
import type { LevelCard } from '#lib/shared/catalogue.ts';

export type ShownSaber = SaberChoice & { title: string };

export async function publicLevel(
	database: Queryable,
	levelId: string | undefined
): Promise<LevelCard | undefined> {
	if (!levelId) return undefined;
	const query = selectLevels()
		.append(surql` WHERE id = ${levelRecord(levelId)} AND `)
		.append(new BoundQuery(listable));
	const level = await queryFirst<LevelRow>(database, query);
	return level && toCard(level);
}

function ownDesign(id: string): ShownSaber | undefined {
	if (!isOwnSaber(id)) return undefined;
	const design = ownSabers.find((saber) => saber.id === id);
	return design && { source: 'own', id, title: design.title };
}

/** A built-in saber, a public one, or one of the profile's own that its address opens. */
export async function shownSaber(
	database: Queryable,
	userId: string,
	choice: SaberChoice | undefined
): Promise<ShownSaber | undefined> {
	if (!choice) return undefined;
	if (choice.source === 'own') return ownDesign(choice.id);
	const saber = await findSaber(database, choice.id);
	if (saber?.kind !== 'saber' || !isSaberAccessible(saber)) return undefined;
	if (saber.visibility !== 'public' && saber.ownerId !== userId) return undefined;
	return { ...choice, title: saber.title };
}
