/** Which sabers, shared stages, shapes and patterns a level holds, and the levels that hold one of them. */
import { BoundQuery, surql, type Surreal } from 'surrealdb';
import { saberOf } from '#lib/elements/levelData.ts';
import { showOf } from '#lib/elements/showFiles.ts';
import { patternIdsIn, readLevel, type Level } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { blockedRecords } from '#lib/server/friends/friendRecords.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import type { LevelCard } from '#lib/shared/catalogue.ts';
import { shapeCopies } from '#lib/stages/stageContent.ts';
import { stageIdsIn } from '#lib/stages/stageIds.ts';
import { levelRecord, selectLevels, toCard, type LevelRow } from './levelRecords';
import { listable } from './search';

export interface LevelUses {
	/** The one its mapper recommends, if any. It may be a design of the site. */
	usedSabers: string[];
	usedStages: string[];
	usedShapes: string[];
	usedPatterns: string[];
}

/** One page of the levels that use something. */
export interface LevelsUsing {
	levels: LevelCard[];
	total: number;
	/** From 1. */
	page: number;
	pageCount: number;
}

const usingPageSize = 12;
/** Of each kind; more than any real level has. */
const mostUses = 200;
const sharedId = /^[a-z0-9]{8,40}$/;
const noUses: LevelUses = { usedSabers: [], usedStages: [], usedShapes: [], usedPatterns: [] };

/** The ids come out of an uploaded file. */
function checkedIds(ids: Iterable<string>): string[] {
	return [...new Set(ids)].filter((id) => sharedId.test(id)).slice(0, mostUses);
}

/** Its id was checked while reading it. */
function recommendedSaber(level: Level): string[] {
	const saber = saberOf(level);
	if (!saber) return [];
	return [saber.id];
}

export function usesOf(level: Level): LevelUses {
	const shows = level.difficulties.map(showOf);
	return {
		usedSabers: recommendedSaber(level),
		usedStages: checkedIds(stageIdsIn(shows)),
		usedShapes: checkedIds(shows.flatMap((show) => [...shapeCopies(show).keys()])),
		usedPatterns: checkedIds(patternIdsIn(level))
	};
}

/** Public levels only, the newest first. `page` is that of the address. */
export async function levelsUsing(
	database: Queryable,
	use: { field: keyof LevelUses; id: string },
	user: SessionUser | undefined,
	page: string | null
): Promise<LevelsUsing> {
	const condition = new BoundQuery(` WHERE ${listable} AND ${use.field} CONTAINS `);
	condition.append(surql`${use.id}`);
	if (user) condition.append(surql` AND owner NOT IN ${await blockedRecords(database, user.id)}`);
	const counting = new BoundQuery('SELECT count() AS total FROM level')
		.append(condition)
		.append(new BoundQuery(' GROUP ALL'));
	const counted = await queryFirst<{ total: number }>(database, counting);
	const total = counted?.total || 0;
	const pageCount = Math.max(1, Math.ceil(total / usingPageSize));
	const shown = Math.min(pageCount, Math.max(1, Math.floor(Number(page)) || 1));
	const query = selectLevels().append(condition).append(surql` ORDER BY publishedAt DESC, id
			LIMIT ${usingPageSize} START ${(shown - 1) * usingPageSize}`);
	const levels = await queryRows<LevelRow>(database, query);
	return { levels: levels.map(toCard), total, page: shown, pageCount };
}

async function storedUses(storage: BlobStorage, archiveHash: string): Promise<LevelUses> {
	const archive = await storage.get(archiveHash);
	if (!archive) return noUses;
	try {
		return usesOf(await readLevel(new Uint8Array(archive)));
	} catch (error) {
		console.error('A stored level could not be searched for what it uses', error);
		return noUses;
	}
}

/** For the levels published before this was kept: one after the other, until none is left. */
export async function findMissingUses(surreal: Surreal, storage: BlobStorage): Promise<void> {
	for (;;) {
		const level = await queryFirst<{ id: string; archiveHash: string }>(
			surreal,
			surql`SELECT record::id(id) AS id, archiveHash FROM level
				WHERE usedStages = NONE AND filesPurged = false LIMIT 1`
		);
		if (!level) return;
		const uses = await storedUses(storage, level.archiveHash);
		// A new version that came in meanwhile knows better
		await surreal.query(
			surql`UPDATE ${levelRecord(level.id)} MERGE ${uses} WHERE usedStages = NONE`
		);
	}
}
