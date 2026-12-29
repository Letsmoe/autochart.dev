/** Searching the listed levels, from the address's parameters to a page of cards. */
import { BoundQuery, surql, type RecordId } from 'surrealdb';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { difficultyNames, type LevelCard } from '#lib/shared/catalogue.ts';
import { normalizeTag } from './levelInput';
import { selectLevels, toCard, type LevelRow } from './levelRecords';
import { recommendationField, recommendedFirst } from './recommendation';

const orders = {
	recommended: recommendedFirst,
	new: 'publishedAt DESC',
	popular: 'score DESC, downloadCount DESC, publishedAt DESC'
};

export type SearchSort = keyof typeof orders;

export interface SearchFilters {
	text: string;
	difficulty: string;
	minimumNotesPerSecond: number | undefined;
	maximumNotesPerSecond: number | undefined;
	tags: string[];
	stage: string;
	/** Only levels without the label for generated ones. */
	handmade: boolean;
	sort: SearchSort;
	page: number;
}

export interface SearchResult {
	levels: LevelCard[];
	/** The page that is shown: the last one if a later one was asked for. */
	page: number;
	pageCount: number;
}

export const pageSize = 24;

/** SurrealQL condition for the levels that lists may show. */
export const listable = `visibility = 'public' AND moderation = 'visible' AND takenDown = false
	AND filesPurged = false AND owner.suspended != true`;

function optionalNumber(value: string | null): number | undefined {
	if (!value) return undefined;
	const number = Number(value);
	if (!Number.isFinite(number) || number < 0) return undefined;
	return number;
}

function parameter(parameters: URLSearchParams, name: string): string {
	const value = parameters.get(name);
	if (!value) return '';
	return value.trim().slice(0, 200);
}

function parseSort(sort: string | null): SearchSort {
	if (sort === 'new' || sort === 'popular') return sort;
	return 'recommended';
}

export function parseSearchFilters(parameters: URLSearchParams): SearchFilters {
	const filters: SearchFilters = {
		text: parameter(parameters, 'q'),
		difficulty: parameter(parameters, 'difficulty'),
		minimumNotesPerSecond: optionalNumber(parameters.get('minimumSpeed')),
		maximumNotesPerSecond: optionalNumber(parameters.get('maximumSpeed')),
		tags: parameter(parameters, 'tags').split(',').map(normalizeTag).filter(Boolean),
		stage: parameter(parameters, 'stage'),
		handmade: parameter(parameters, 'handmade') === '1',
		sort: parseSort(parameters.get('sort')),
		page: Math.min(1000, Math.max(1, Math.floor(Number(parameters.get('page')) || 1)))
	};
	if (!difficultyNames.includes(filters.difficulty)) filters.difficulty = '';
	return filters;
}

/** Difficulty and speed have to hold for the same difficulty of a level. */
function difficultyCondition(filters: SearchFilters): BoundQuery | undefined {
	const { difficulty, minimumNotesPerSecond, maximumNotesPerSecond } = filters;
	const parts: BoundQuery[] = [];
	if (difficulty) parts.push(surql`name = ${difficulty}`);
	if (minimumNotesPerSecond !== undefined) {
		parts.push(surql`notesPerSecond >= ${minimumNotesPerSecond}`);
	}
	if (maximumNotesPerSecond !== undefined) {
		parts.push(surql`notesPerSecond <= ${maximumNotesPerSecond}`);
	}
	if (parts.length === 0) return undefined;
	const condition = new BoundQuery(' AND array::len(difficulties[WHERE true');
	for (const part of parts) {
		condition.append(new BoundQuery(' AND ')).append(part);
	}
	return condition.append(new BoundQuery(']) > 0'));
}

/** The people whose name has a word that begins like this. */
async function ownersNamed(database: Queryable, word: string): Promise<RecordId[]> {
	const start = word.toLowerCase();
	const query = surql`SELECT VALUE id FROM user WHERE string::starts_with(string::lowercase(name), ${start})
		OR string::lowercase(name) CONTAINS ${` ${start}`}`;
	return queryRows<RecordId>(database, query);
}

/** Every word has to be in what is known about the level or in the name of who published it. */
export async function textCondition(database: Queryable, text: string): Promise<BoundQuery> {
	const words = text.split(/\s+/).filter(Boolean);
	const owners = await Promise.all(words.map((word) => ownersNamed(database, word)));
	const condition = new BoundQuery('');
	words.forEach((word, index) => {
		condition.append(surql` AND (searchText @@ ${word} OR owner IN ${owners[index]})`);
	});
	return condition;
}

/** SurrealQL for the listed levels that pass the filters, beginning with WHERE. */
export async function matchingLevels(
	database: Queryable,
	filters: SearchFilters
): Promise<BoundQuery> {
	const query = new BoundQuery(` WHERE ${listable}`);
	if (filters.text) query.append(await textCondition(database, filters.text));
	if (filters.stage) query.append(surql` AND environmentName = ${filters.stage}`);
	if (filters.handmade) query.append(new BoundQuery(' AND aiGenerated = false'));
	if (filters.tags.length > 0) query.append(surql` AND tags CONTAINSALL ${filters.tags}`);
	const difficulties = difficultyCondition(filters);
	if (difficulties) query.append(difficulties);
	return query;
}

async function countLevels(database: Queryable, condition: BoundQuery): Promise<number> {
	const query = new BoundQuery('SELECT count() AS total FROM level')
		.append(condition)
		.append(new BoundQuery(' GROUP ALL'));
	const counted = await queryFirst<{ total: number }>(database, query);
	if (counted === undefined) return 0;
	return counted.total;
}

export async function searchLevels(
	database: Queryable,
	filters: SearchFilters
): Promise<SearchResult> {
	const condition = await matchingLevels(database, filters);
	const pageCount = Math.max(1, Math.ceil((await countLevels(database, condition)) / pageSize));
	const page = Math.min(filters.page, pageCount);
	const query = selectLevels(`, ${recommendationField}`)
		.append(condition)
		// Without the id, levels of the same rank could show up on two pages
		.append(new BoundQuery(` ORDER BY ${orders[filters.sort]}, id`))
		.append(surql` LIMIT ${pageSize} START ${(page - 1) * pageSize}`);
	const found = await queryRows<LevelRow>(database, query);
	return { levels: found.map(toCard), page, pageCount };
}

/** The stages that public levels use, for the filter. */
export async function usedStages(database: Queryable): Promise<string[]> {
	const query = new BoundQuery(
		`SELECT environmentName FROM level WHERE ${listable} GROUP BY environmentName`
	);
	const rows = await queryRows<{ environmentName: string }>(database, query);
	return rows.map((row) => row.environmentName).filter(Boolean);
}
