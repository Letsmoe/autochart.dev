/** Saving, sharing, taking over and deleting patterns. */
import { surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import {
	asBorrowed,
	holdsBorrowed,
	parseContent,
	parseName,
	parseTags,
	PatternError,
	withoutSource,
	patternLimits,
	patternLists,
	type Pattern,
	type PatternContent
} from '#lib/shared/patterns.ts';
import {
	findPattern,
	isPatternAccessible,
	patternRecord,
	toPattern,
	type PatternRow
} from './patternRecords';

export interface PatternChange {
	name: unknown;
	tags: unknown;
	isPublic: unknown;
}

function newPatternId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

function checked<Result>(parse: () => Result): Result {
	try {
		return parse();
	} catch (failure) {
		if (failure instanceof PatternError) throw new RequestError(400, failure.message);
		throw failure;
	}
}

/** The same objects give the same hash, whoever is said to have made them. */
function hashOf(content: PatternContent): string {
	const bare = patternLists.map((name) => content[name].map(withoutSource));
	return hashContent(new TextEncoder().encode(JSON.stringify(bare)));
}

export class PatternService {
	constructor(private readonly surreal: Surreal) {}

	async create(owner: SessionUser, name: unknown, content: unknown): Promise<Pattern> {
		const parsed = checked(() => ({ name: parseName(name), content: parseContent(content) }));
		const adoptedFrom = await this.originalOf(parsed.content);
		return this.insert(owner, { ...parsed, tags: [], isAdopted: false, adoptedFrom });
	}

	/** A copy of what somebody else shared, or the own pattern itself. */
	async adopt(user: SessionUser, id: string): Promise<Pattern> {
		const shared = await findPattern(this.surreal, id);
		if (!shared || !isPatternAccessible(shared)) {
			throw new RequestError(404, 'There is no such pattern.');
		}
		if (shared.ownerId === user.id) return toPattern(shared);
		const { name, tags, content } = toPattern(shared);
		return this.insert(user, {
			name,
			tags,
			content: asBorrowed(content),
			isAdopted: true,
			adoptedFrom: id
		});
	}

	/** Changes the name and the tags, and shares the pattern or takes it back. */
	async change(user: SessionUser, id: string, change: PatternChange): Promise<Pattern> {
		const pattern = await this.ownedPattern(user, id);
		if (pattern.moderation === 'removed') {
			throw new RequestError(403, 'This pattern was removed by a moderator.');
		}
		const name = checked(() => parseName(change.name));
		const tags = checked(() => parseTags(change.tags));
		const isPublic = change.isPublic === true;
		if (isPublic) await this.assertMayShare(pattern);
		const searchText = [name, ...tags].join(' ');
		await this.surreal.query(
			surql`UPDATE ${patternRecord(id)} MERGE ${{ name, tags, isPublic, searchText }}`
		);
		await this.surreal.query(surql`UPDATE ${patternRecord(id)}
			SET publishedAt = time::now() WHERE isPublic AND publishedAt = NONE`);
		return toPattern({ ...pattern, name, tags, isPublic });
	}

	/** The record of a removed pattern stays, since it keeps its objects from being shared again. */
	async delete(user: SessionUser, id: string): Promise<void> {
		const pattern = await this.ownedPattern(user, id);
		if (pattern.moderation === 'removed') {
			throw new RequestError(403, 'This pattern was removed by a moderator.');
		}
		await this.deleteRecords(id);
	}

	/** Patterns and the name on reports, for the deletion of an account. */
	async removeUserContent(userId: string): Promise<void> {
		const user = userRecord(userId);
		const ids = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM pattern WHERE owner = ${user}`
		);
		for (const id of ids) {
			await this.deleteRecords(id);
		}
		await this.surreal.query(
			surql`UPDATE patternReport SET reporter = NONE, contactAddress = NONE WHERE reporter = ${user}`
		);
	}

	/** Of a pattern that was adopted before its taker signed in, or saved again from a level. */
	private async originalOf(content: PatternContent): Promise<string | undefined> {
		if (!holdsBorrowed(content)) return undefined;
		const found = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM pattern
				WHERE contentHash = ${hashOf(content)} AND isPublic = true LIMIT 1`
		);
		return found[0];
	}

	private async insert(
		owner: SessionUser,
		pattern: Pick<Pattern, 'name' | 'tags' | 'content' | 'isAdopted' | 'adoptedFrom'>
	): Promise<Pattern> {
		await this.assertBelowLimit(owner);
		const id = newPatternId();
		const record = {
			owner: userRecord(owner.id),
			name: pattern.name,
			tags: pattern.tags,
			content: JSON.stringify(pattern.content),
			contentHash: hashOf(pattern.content),
			isAdopted: pattern.isAdopted,
			adoptedFrom: pattern.adoptedFrom,
			searchText: [pattern.name, ...pattern.tags].join(' ')
		};
		await this.surreal.query(surql`CREATE ${patternRecord(id)} CONTENT ${record}`);
		return { ...pattern, id, isPublic: false, moderation: 'visible' };
	}

	private async assertMayShare(pattern: PatternRow): Promise<void> {
		const { content } = toPattern(pattern);
		if (pattern.isAdopted || holdsBorrowed(content)) {
			throw new RequestError(403, "This pattern holds somebody else's notes.");
		}
		const removed = await queryFirst(
			this.surreal,
			surql`SELECT id FROM pattern
				WHERE contentHash = ${pattern.contentHash} AND moderation = 'removed' LIMIT 1`
		);
		if (removed) throw new RequestError(403, 'A moderator removed this pattern.');
	}

	/** Others get the same answer as for a pattern that does not exist. */
	private async ownedPattern(user: SessionUser, id: string): Promise<PatternRow> {
		const pattern = await findPattern(this.surreal, id);
		if (pattern?.ownerId !== user.id) {
			throw new RequestError(404, 'There is no such pattern among yours.');
		}
		return pattern;
	}

	private async assertBelowLimit(owner: SessionUser): Promise<void> {
		const patterns = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM pattern WHERE owner = ${userRecord(owner.id)}`
		);
		const { patternsPerUser } = patternLimits;
		if (patterns.length >= patternsPerUser) {
			throw new RequestError(409, `An account holds up to ${patternsPerUser} patterns.`);
		}
	}

	private async deleteRecords(id: string): Promise<void> {
		const record = patternRecord(id);
		await this.surreal.query(settleReports('pattern', record, { outcome: 'deleted' }));
		await this.surreal.query(surql`DELETE ${record}`);
	}
}
