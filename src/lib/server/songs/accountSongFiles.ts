/**
 * The files of songs that only their owner gets back: those of unfinished levels and those for headsets. Equal
 * songs share a file, so none may be removed while another upload is storing it: changes run one at a time.
 */
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { queryFirst } from '#lib/server/db/client.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { createLock } from '#lib/server/storage/lock.ts';

export class AccountSongFiles {
	/** Storing or removing a file, together with the change of the record that names it, has to run in here. */
	readonly withLock = createLock();

	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage
	) {}

	put(song: Uint8Array): Promise<string> {
		return this.storage.put(song);
	}

	get(hash: string): Promise<Uint8Array | undefined> {
		return this.storage.get(hash);
	}

	/** Keeps a file that a record other than the given ones refers to. */
	async removeUnlessShared(hash: string, records: RecordId[]): Promise<void> {
		const references = [
			surql`SELECT id FROM levelInProgress
				WHERE songHash = ${hash} AND id NOT IN ${records} LIMIT 1`,
			surql`SELECT id FROM headsetSong
				WHERE fileHash = ${hash} AND id NOT IN ${records} LIMIT 1`,
			surql`SELECT id FROM challenge
				WHERE songHash = ${hash} AND id NOT IN ${records} LIMIT 1`
		];
		for (const reference of references) {
			if (await queryFirst(this.surreal, reference)) return;
		}
		await this.storage.remove(hash);
	}
}
