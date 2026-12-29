/** The unfinished levels that everybody may watch, for their page. */
import { BoundQuery, surql } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { openLevelPath, openLevelsPerPage, type OpenLevelEntry } from '#lib/shared/openLevels.ts';
import { watchable } from './openLevelRecords';
import { progressRecordOf } from './sharedRecords';

interface ListedRow extends Omit<OpenLevelEntry, 'editedAt' | 'viewerCount' | 'coverAddress'> {
	levelId: string;
	revision: number;
	hasCover: boolean;
	updatedAt: unknown;
}

interface OpenLevelPage {
	levels: OpenLevelEntry[];
	/** From 1. */
	page: number;
	pageCount: number;
}

const listed = `audience = 'everybody' AND ${watchable}`;

function toEntry(row: ListedRow, live: ReadonlyMap<string, number>): OpenLevelEntry {
	const { levelId, revision, hasCover, updatedAt, ...entry } = row;
	let coverAddress = '';
	if (hasCover) coverAddress = `${openLevelPath(entry.id)}/cover?revision=${revision}`;
	const editedAt = new Date(String(updatedAt)).toISOString();
	return { ...entry, editedAt, coverAddress, viewerCount: live.get(levelId) || 0 };
}

/** Those of the search's filters that an unfinished level has something for. */
export interface OpenLevelFilters {
	text: string;
	difficulty: string;
}

const noFilters: OpenLevelFilters = { text: '', difficulty: '' };

/** SurrealQL beginning with WHERE. Every word has to be in the song, the artist or the owner's name. */
function matching({ text, difficulty }: OpenLevelFilters): BoundQuery {
	const condition = new BoundQuery(` WHERE ${listed}`);
	for (const word of text.toLowerCase().split(/\s+/).filter(Boolean)) {
		condition.append(surql` AND string::lowercase(string::concat(level.songName OR '', ' ',
			level.songAuthorName OR '', ' ', owner.name)) CONTAINS ${word}`);
	}
	if (difficulty) {
		condition.append(
			surql` AND array::len(level.difficulties[WHERE name = ${difficulty}] OR []) > 0`
		);
	}
	return condition;
}

async function countListed(database: Queryable, condition: BoundQuery): Promise<number> {
	const query = new BoundQuery('SELECT count() AS total FROM openLevel')
		.append(condition)
		.append(new BoundQuery(' GROUP ALL'));
	const counted = await queryFirst<{ total: number }>(database, query);
	return counted?.total || 0;
}

/** Those being edited first. `live` has the numbers of viewers of these, by the level in progress. */
export async function listOpenLevels(
	database: Queryable,
	live: ReadonlyMap<string, number>,
	wantedPage: number,
	filters: OpenLevelFilters = noFilters
): Promise<OpenLevelPage> {
	const condition = matching(filters);
	const total = await countListed(database, condition);
	const pageCount = Math.max(1, Math.ceil(total / openLevelsPerPage));
	const page = Math.min(pageCount, Math.max(1, wantedPage));
	const liveRecords = [...live.keys()].map(progressRecordOf);
	const query = new BoundQuery(`SELECT record::id(id) AS id, record::id(level) AS levelId,
		level.songName AS songName, level.songAuthorName AS songAuthorName,
		record::id(owner) AS ownerId, owner.name AS ownerName, level.difficulties AS difficulties,
		level.updatedAt AS updatedAt, level.revision AS revision, level.cover != NONE AS hasCover, `)
		.append(surql`level IN ${liveRecords} AS isLive`)
		.append(new BoundQuery(' FROM openLevel'))
		.append(condition)
		.append(new BoundQuery(' ORDER BY isLive DESC, updatedAt DESC, id'))
		.append(surql` LIMIT ${openLevelsPerPage} START ${(page - 1) * openLevelsPerPage}`);
	const rows = await queryRows<ListedRow>(database, query);
	return { levels: rows.map((row) => toEntry(row, live)), page, pageCount };
}
