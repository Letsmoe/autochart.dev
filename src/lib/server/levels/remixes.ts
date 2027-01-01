/** Starting remixes, and what a level's page says about them. */
import { BoundQuery, surql } from 'surrealdb';
import { chartsOf, readLevel, recordGenerated, writeLevel, type Level } from '#lib/level/index.ts';
import { withMapperName } from '#lib/level/mapperName.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, type Queryable } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { newProgressId } from '#lib/shared/levelsInProgress.ts';
import { isOwner } from './access';
import { findLevel, isAccessible, levelRecord, type LevelRow } from './levelRecords';
import type { LevelsInProgress } from './levelsInProgress';
import { noteRemixSource, removeRemixSourcesOf } from './remixSources';
import { listable } from './search';

/** A level as the pages of its remixes and of its original name it. */
export interface LinkedLevel {
	id: string;
	title: string;
	ownerName: string;
}

export interface RemixLinks {
	/** Whether this level is a remix. */
	isRemix: boolean;
	/** Only while the original is public and visible. */
	original?: LinkedLevel;
	remixes: LinkedLevel[];
}

const shownRemixes = 50;
const linkedFields = 'record::id(id) AS id, title, owner.name AS ownerName';

/** Only what is public and visible, and only with the owner's consent. */
export function isRemixable(level: LevelRow): boolean {
	return level.remixAllowed === true && level.visibility === 'public' && isAccessible(level);
}

async function originalOf(database: Queryable, level: LevelRow): Promise<LinkedLevel | undefined> {
	if (!level.remixOf) return undefined;
	const query = new BoundQuery(`SELECT ${linkedFields} FROM level WHERE ${listable}`);
	query.append(surql` AND id = ${level.remixOf}`);
	return queryFirst<LinkedLevel>(database, query);
}

export async function remixLinks(database: Queryable, level: LevelRow): Promise<RemixLinks> {
	const query = new BoundQuery(`SELECT ${linkedFields}, publishedAt FROM level WHERE ${listable}`);
	query.append(surql` AND remixOf = ${levelRecord(level.id)}
		ORDER BY publishedAt DESC LIMIT ${shownRemixes}`);
	const [original, remixes] = await Promise.all([
		originalOf(database, level),
		queryRows<LinkedLevel>(database, query)
	]);
	return {
		isRemix: level.remixOf !== undefined,
		original,
		remixes: remixes.map(({ id, title, ownerName }) => ({ id, title, ownerName }))
	};
}

/**
 * The copy of a generated level counts as not edited by hand yet. Its original's owner was named as the mapper
 * only for having generated it, so the remixer takes their place.
 */
function copyFor(user: SessionUser, original: LevelRow, level: Level): Level {
	if (!original.aiGenerated) return level;
	const copy = recordGenerated(level);
	if (copy.info.levelAuthorName !== original.ownerName) return withMapperName(copy, user.name);
	return { ...copy, info: { ...copy.info, levelAuthorName: user.name } };
}

export class Remixes {
	constructor(
		private readonly surreal: Queryable,
		private readonly storage: BlobStorage,
		private readonly levelsInProgress: LevelsInProgress
	) {}

	/** For the deletion of an account. */
	async removeAllOf(userId: string): Promise<void> {
		await removeRemixSourcesOf(this.surreal, userId);
	}

	/** Copies the newest version into a new level in progress and resolves to its id. */
	async start(user: SessionUser, levelId: string): Promise<string> {
		const original = await this.remixableLevel(user, levelId);
		const archive = await this.storage.get(original.archiveHash);
		if (!archive) throw new RequestError(404, 'There is no such level to remix.');
		const level = copyFor(user, original, await readLevel(new Uint8Array(archive)));
		const progressId = await this.keep(user, original, level);
		await noteRemixSource(this.surreal, user.id, {
			original: levelRecord(original.id),
			progressId,
			songHash: original.songHash,
			aiGenerated: original.aiGenerated,
			charts: chartsOf(level)
		});
		return progressId;
	}

	private async remixableLevel(user: SessionUser, levelId: string): Promise<LevelRow> {
		const level = await findLevel(this.surreal, levelId);
		if (!level || !isRemixable(level)) {
			throw new RequestError(404, 'There is no such level to remix.');
		}
		if (isOwner(level, user)) {
			throw new RequestError(409, 'Open your own level in the editor instead.');
		}
		return level;
	}

	/** The song is kept apart from the charts, as the editor does. */
	private async keep(user: SessionUser, original: LevelRow, level: Level): Promise<string> {
		const { songFileName } = level.info;
		const song = level.files.get(songFileName);
		if (!song) throw new RequestError(404, 'There is no such level to remix.');
		const files = new Map(level.files);
		files.delete(songFileName);
		const progressId = newProgressId();
		await this.levelsInProgress.save(user, progressId, {
			content: await writeLevel({ ...level, files }),
			cover: await this.coverOf(original),
			publishedId: '',
			basedOn: 0
		});
		await this.keepSong(user, progressId, song);
		return progressId;
	}

	private async coverOf(original: LevelRow): Promise<Uint8Array | undefined> {
		if (!original.coverHash) return undefined;
		const cover = await this.storage.get(original.coverHash);
		if (!cover) return undefined;
		return new Uint8Array(cover);
	}

	/** A level in progress without its song is of no use, so a refused song removes it again. */
	private async keepSong(user: SessionUser, progressId: string, song: Uint8Array): Promise<void> {
		try {
			await this.levelsInProgress.keepSong(user, progressId, song);
		} catch (error) {
			await this.levelsInProgress.remove(user, progressId);
			throw error;
		}
	}
}
