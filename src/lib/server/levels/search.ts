/** Searching the listed levels, from the address's parameters to a page of cards. */
import { BoundQuery, surql } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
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
	sort: SearchSort;
	page: number;
}

export interface SearchResult {
	levels: LevelCard[];
	hasNextPage: boolean;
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

/** The listed levels that pass the filters, in no particular order. */
export function matchingLevels(filters: SearchFilters): BoundQuery {
	const query = selectLevels(`, ${recommendationField}`);
	query.append(new BoundQuery(` WHERE ${listable}`));
	if (filters.text) query.append(surql` AND searchText @@ ${filters.text}`);
	if (filters.stage) query.append(surql` AND environmentName = ${filters.stage}`);
	if (filters.tags.length > 0) query.append(surql` AND tags CONTAINSALL ${filters.tags}`);
	const difficulties = difficultyCondition(filters);
	if (difficulties) query.append(difficulties);
	return query;
}

function searchQuery(filters: SearchFilters): BoundQuery {
	const start = (filters.page - 1) * pageSize;
	return matchingLevels(filters)
		.append(new BoundQuery(` ORDER BY ${orders[filters.sort]}`))
		.append(surql` LIMIT ${pageSize + 1} START ${start}`);
}

export async function searchLevels(
	database: Queryable,
	filters: SearchFilters
): Promise<SearchResult> {
	const found = await queryRows<LevelRow>(database, searchQuery(filters));
	return {
		levels: found.slice(0, pageSize).map(toCard),
		hasNextPage: found.length > pageSize
	};
}

/** The stages that public levels use, for the filter. */
export async function usedStages(database: Queryable): Promise<string[]> {
	const query = new BoundQuery(
		`SELECT environmentName FROM level WHERE ${listable} GROUP BY environmentName`
	);
	const rows = await queryRows<{ environmentName: string }>(database, query);
	return rows.map((row) => row.environmentName).filter(Boolean);
}
