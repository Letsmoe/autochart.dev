/**
 * Versions of the levels in progress of accounts. Only the owner of a level lists, opens and deletes them: a
 * version may hold what was removed before somebody else was invited. The caller has checked who asks.
 */
import { surql, type Surreal } from 'surrealdb';
import { LevelError, type Level } from '#lib/level/index.ts';
import { unzip } from '#lib/level/zip.ts';
import { queryFirst } from '#lib/server/db/client.ts';
import { idOf } from '#lib/server/db/recordId.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { progressRecordOf } from '#lib/server/sharing/sharedRecords.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import { progressLimits } from '#lib/shared/levelsInProgress.ts';
import { versionLimits, type VersionReason, type VersionSummary } from '#lib/shared/versions.ts';
import { fingerprintOf, noteCountOf, packVersion, unpackVersion } from '#lib/versions/content.ts';
import { dueReason, isLargeChange, thinnedOut, type Moments } from '#lib/versions/thinning.ts';
import {
	createRecord,
	deleteRecords,
	deleteRecordsOfLevel,
	limitVersionBytes,
	listRecords,
	versionRecord
} from './versionRecords';

export interface VersionRequest {
	name: string;
	reason: VersionReason;
	/** A zip of the level. */
	content: Uint8Array;
	/** When the level was like this, for a version that waited in a browser. */
	createdAt: Date;
}

const zipLimits = {
	archiveBytes: versionLimits.contentBytes,
	entries: levelLimits.files,
	entryBytes: progressLimits.unpackedBytes,
	totalBytes: progressLimits.unpackedBytes
};

const missing = 'There is no such version.';

/** Written anew from what was read, so nothing hidden in the upload is kept. */
async function inspect(upload: Uint8Array): Promise<Level> {
	try {
		unzip(upload, zipLimits);
		return await unpackVersion(upload);
	} catch (error) {
		if (error instanceof LevelError) throw new RequestError(422, error.message);
		throw error;
	}
}

export class ProgressVersions {
	/** So that two requests cannot both take the last place or keep the same twice. */
	private readonly withLock = createLock();
	/** Of the levels that several people edit, by their ids. */
	private readonly moments = new Map<string, Moments>();

	constructor(private readonly surreal: Surreal) {}

	/** Newest first. */
	async list(levelId: string): Promise<VersionSummary[]> {
		const versions = await listRecords(this.surreal, levelId);
		return versions.map(({ fingerprint, ...summary }) => {
			void fingerprint;
			return summary;
		});
	}

	async content(levelId: string, versionId: string): Promise<Uint8Array> {
		const found = await queryFirst<{ content: ArrayBuffer }>(
			this.surreal,
			surql`SELECT content FROM ${versionRecord(versionId)}
				WHERE level = ${progressRecordOf(levelId)}`
		);
		if (!found) throw new RequestError(404, missing);
		return new Uint8Array(found.content);
	}

	async add(levelId: string, request: VersionRequest): Promise<void> {
		const level = await inspect(request.content);
		await this.keep(levelId, level, request);
	}

	async remove(levelId: string, versionId: string): Promise<void> {
		await this.content(levelId, versionId);
		await deleteRecords(this.surreal, [versionId]);
	}

	/** For a notice that has become final. */
	async removeAllOfLevel(levelId: string): Promise<void> {
		await deleteRecordsOfLevel(this.surreal, levelId);
		this.moments.delete(levelId);
	}

	/**
	 * Keeps the level as it is stored, before something that does not come from the editor overwrites it, as
	 * an upload from a headset.
	 */
	async keepStored(levelId: string): Promise<void> {
		const stored = await queryFirst<{ content: ArrayBuffer }>(
			this.surreal,
			surql`SELECT content FROM ${progressRecordOf(levelId)}`
		);
		if (!stored) return;
		const level = await unpackVersion(new Uint8Array(stored.content));
		await this.keepByItself(levelId, level, 'session');
	}

	/** For every change to a level that several people edit, before it is taken over. */
	async noticeSharedChange(levelId: string, before: Level, after: Level): Promise<void> {
		const now = Date.now();
		const moments = this.moments.get(levelId) || (await this.storedMoments(levelId));
		const reason = dueReason(moments, now, isLargeChange(before, after));
		if (reason === undefined) {
			this.moments.set(levelId, { ...moments, lastChangeAt: now });
			return;
		}
		this.moments.set(levelId, { lastKeptAt: now, lastChangeAt: now });
		await this.keepByItself(levelId, before, reason);
	}

	private async storedMoments(levelId: string): Promise<Moments> {
		const versions = await listRecords(this.surreal, levelId);
		const newest = versions.find(({ reason }) => reason !== 'named');
		return { lastKeptAt: newest?.createdAt, lastChangeAt: newest?.createdAt };
	}

	private async keepByItself(levelId: string, level: Level, reason: VersionReason): Promise<void> {
		const content = await packVersion(level);
		if (content.length > versionLimits.contentBytes) return;
		const request = { name: '', reason, content, createdAt: new Date() };
		await this.keep(levelId, await unpackVersion(content), request);
	}

	private keep(levelId: string, level: Level, request: VersionRequest): Promise<void> {
		return this.withLock(async () => {
			const ownerId = await this.ownerOf(levelId);
			const content = await packVersion(level);
			const fingerprint = await fingerprintOf(level);
			const versions = await listRecords(this.surreal, levelId);
			if (request.reason !== 'named') {
				// The same is not kept twice in a row
				if (versions[0]?.fingerprint === fingerprint) return;
			} else {
				this.assertNamedRoom(versions, content.length);
			}
			await this.assertAccountRoom(ownerId, content.length);
			const added = {
				...request,
				content,
				fingerprint,
				noteCount: noteCountOf(level)
			};
			await createRecord(this.surreal, ownerId, levelId, added);
			await deleteRecords(this.surreal, thinnedOut(await listRecords(this.surreal, levelId)));
		});
	}

	private assertNamedRoom(versions: VersionSummary[], bytes: number): void {
		const named = versions.filter(({ reason }) => reason === 'named');
		const total = named.reduce((sum, { contentBytes }) => sum + contentBytes, bytes);
		if (named.length < versionLimits.namedPerLevel && total <= versionLimits.bytesPerLevel) return;
		throw new RequestError(507, 'This level has too many named versions. Delete one first.');
	}

	/** Versions count to what an account keeps of unfinished levels. */
	private async assertAccountRoom(ownerId: string, bytes: number): Promise<void> {
		const levels = await queryFirst<{ total: number }>(
			this.surreal,
			surql`SELECT math::sum(contentBytes) AS total FROM levelInProgress
				WHERE owner = type::record('user', ${ownerId}) GROUP ALL`
		);
		const room = progressLimits.contentBytesPerUser - (levels?.total || 0) - bytes;
		const used = await limitVersionBytes(this.surreal, ownerId, room);
		if (used <= room) return;
		throw new RequestError(507, 'Your account is full. Delete an unfinished level or a version.');
	}

	private async ownerOf(levelId: string): Promise<string> {
		const level = await queryFirst<{ owner: Parameters<typeof idOf>[0] }>(
			this.surreal,
			surql`SELECT owner FROM ${progressRecordOf(levelId)}`
		);
		if (!level) throw new RequestError(404, 'There is no such level.');
		return idOf(level.owner);
	}
}
