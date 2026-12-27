/** Searching the listed sabers or shapes, for the site's pages and for the mod. */
import { BoundQuery, surql } from 'surrealdb';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { listable, selectSabers, type SaberRow } from './saberRecords';

export interface SaberSearch {
	text: string;
	sort: 'new' | 'downloads';
	/** From 0. */
	page: number;
}

export interface SaberSearchResult {
	sabers: SaberRow[];
	hasMore: boolean;
}

export const saberPageSize = 20;
const lastPage = 500;

const orders: Record<SaberSearch['sort'], string> = {
	new: 'publishedAt DESC',
	downloads: 'downloadCount DESC, publishedAt DESC'
};

/** From the parameters `query`, `sort` and `page`. Whatever makes no sense counts as left out. */
export function parseSaberSearch(parameters: URLSearchParams): SaberSearch {
	const search: SaberSearch = {
		text: (parameters.get('query') || '').trim().slice(0, 200),
		sort: 'new',
		page: Math.min(lastPage, Math.max(0, Math.floor(Number(parameters.get('page')) || 0)))
	};
	if (parameters.get('sort') === 'downloads') search.sort = 'downloads';
	return search;
}

export async function searchSabers(
	database: Queryable,
	{ text, sort, page }: SaberSearch,
	kind: ModelKind
): Promise<SaberSearchResult> {
	const query = selectSabers().append(new BoundQuery(' WHERE ')).append(listable(kind));
	if (text) query.append(surql` AND searchText @@ ${text}`);
	query
		.append(new BoundQuery(` ORDER BY ${orders[sort]}`))
		.append(surql` LIMIT ${saberPageSize + 1} START ${page * saberPageSize}`);
	const found = await queryRows<SaberRow>(database, query);
	return { sabers: found.slice(0, saberPageSize), hasMore: found.length > saberPageSize };
}
