/** The kept versions of a published level, which only its owner gets. */
import { surql, type Surreal } from 'surrealdb';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { levelRecord } from '#lib/server/levels/levelRecords.ts';
import type { LevelService } from '#lib/server/levels/levelService.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { blockedSongMessage, blockedSongStatus } from '#lib/shared/blockedSongs.ts';

export interface PublishedVersion {
	number: number;
	/** Milliseconds since 1970. */
	createdAt: number;
}

export class PublishedVersions {
	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage,
		private readonly levels: LevelService
	) {}

	/** Newest first, which is the one that is published now. */
	async list(user: SessionUser, levelId: string): Promise<PublishedVersion[]> {
		await this.levels.ownedLevel(user, levelId);
		const rows = await queryRows<{ number: number; createdAt: unknown }>(
			this.surreal,
			surql`SELECT number, createdAt FROM levelVersion
				WHERE level = ${levelRecord(levelId)} ORDER BY number DESC`
		);
		return rows.map(({ number, createdAt }) => ({
			number,
			createdAt: new Date(String(createdAt)).getTime()
		}));
	}

	/** The zip of the version, with its song. */
	async archive(user: SessionUser, levelId: string, number: number): Promise<Uint8Array> {
		await this.levels.ownedLevel(user, levelId);
		const version = await queryFirst<{ archiveHash: string; songHash: string }>(
			this.surreal,
			surql`SELECT archiveHash, songHash FROM levelVersion
				WHERE level = ${levelRecord(levelId)} AND number = ${number}`
		);
		if (!version) throw new RequestError(404, 'There is no such version.');
		if (await this.levels.isSongRefused(version.songHash)) {
			throw new RequestError(blockedSongStatus, blockedSongMessage);
		}
		const content = await this.storage.get(version.archiveHash);
		if (!content) throw new RequestError(404, 'The file is missing.');
		return content;
	}
}
