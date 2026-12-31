/** Patterns as the server reads them, who may see them, and what of them goes to visitors. */
import { BoundQuery, RecordId, surql } from 'surrealdb';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import type { ModerationState } from '#lib/shared/catalogue.ts';
import type { Pattern, PatternContent, SharedPattern } from '#lib/shared/patterns.ts';

export interface PatternRow {
	id: string;
	ownerId: string;
	ownerName: string;
	ownerSuspended: boolean;
	name: string;
	tags: string[];
	content: string;
	contentHash: string;
	isPublic: boolean;
	isAdopted: boolean;
	adoptedFrom?: string;
	moderation: ModerationState;
}

export const patternPageSize = 12;
const lastPage = 500;
const patternId = /^[a-z0-9]{8,40}$/;

/** SurrealQL condition for those that lists may show. */
export const listablePatterns = `isPublic = true AND moderation = 'visible' AND owner.suspended != true`;

export function patternRecord(id: string): RecordId {
	return new RecordId('pattern', id);
}

export function selectPatterns(): BoundQuery {
	return surql`SELECT *, record::id(id) AS id, record::id(owner) AS ownerId,
		owner.name AS ownerName, owner.suspended = true AS ownerSuspended FROM pattern`;
}

/** Finds a pattern in any state; the caller decides who may see it. */
export async function findPattern(
	database: Queryable,
	id: string
): Promise<PatternRow | undefined> {
	if (!patternId.test(id)) return undefined;
	const query = selectPatterns().append(surql` WHERE id = ${patternRecord(id)}`);
	return queryFirst<PatternRow>(database, query);
}

export function isPatternAccessible(pattern: PatternRow): boolean {
	if (!pattern.isPublic || pattern.ownerSuspended) return false;
	return pattern.moderation === 'visible';
}

/** A shared pattern is everyone's to see; otherwise its owner's and, once reported, the staff's. */
export function canViewPattern(pattern: PatternRow, user: SessionUser | undefined): boolean {
	if (may(user, 'models') || isPatternAccessible(pattern)) return true;
	return user !== undefined && pattern.ownerId === user.id;
}

export function toPattern(row: PatternRow): Pattern {
	return {
		id: row.id,
		name: row.name,
		tags: row.tags,
		content: JSON.parse(row.content) as PatternContent,
		isPublic: row.isPublic,
		isAdopted: row.isAdopted,
		adoptedFrom: row.adoptedFrom,
		moderation: row.moderation
	};
}

export function toSharedPattern(row: PatternRow): SharedPattern {
	const { id, name, tags, content } = toPattern(row);
	return { id, name, tags, content, ownerId: row.ownerId, ownerName: row.ownerName };
}

/** All of an account's patterns, newest first. */
export async function listPatternsOf(database: Queryable, ownerId: string): Promise<Pattern[]> {
	const query = selectPatterns().append(
		surql` WHERE owner = ${userRecord(ownerId)} ORDER BY createdAt DESC`
	);
	const rows = await queryRows<PatternRow>(database, query);
	return rows.map(toPattern);
}

/** From the parameters `query` and `page`, which count from 0. The newest come first. */
export async function searchPatterns(
	database: Queryable,
	parameters: URLSearchParams
): Promise<{ patterns: SharedPattern[]; hasMore: boolean }> {
	const text = (parameters.get('query') || '').trim().slice(0, 200);
	const page = Math.min(lastPage, Math.max(0, Math.floor(Number(parameters.get('page')) || 0)));
	const query = selectPatterns().append(new BoundQuery(` WHERE ${listablePatterns}`));
	if (text) query.append(surql` AND searchText @@ ${text}`);
	query
		.append(new BoundQuery(' ORDER BY publishedAt DESC'))
		.append(surql` LIMIT ${patternPageSize + 1} START ${page * patternPageSize}`);
	const rows = await queryRows<PatternRow>(database, query);
	const patterns = rows.slice(0, patternPageSize).map(toSharedPattern);
	return { patterns, hasMore: rows.length > patternPageSize };
}
