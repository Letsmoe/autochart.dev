/** The songs of unfinished levels. Only their owner gets them back. */
import { surql, type RecordId, type Surreal } from 'surrealdb';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import { progressLimits } from '#lib/shared/levelsInProgress.ts';
import { userRecord } from './levelRecords';

/** Whose level it is. */
export type Owner = Pick<SessionUser, 'id'>;

function megabytes(bytes: number): number {
	return bytes / 1_000_000;
}

export class ProgressSongs {
	constructor(
		private readonly surreal: Surreal,
		private readonly files: AccountSongFiles,
		/** Whether a notice or a moderator stands against the song with this hash. */
		private readonly isRefused: (hash: string) => Promise<boolean>
	) {}

	/** Keeps the song of a level that is in the account already. */
	async keep(user: Owner, record: RecordId, upload: Uint8Array): Promise<void> {
		const song = await this.accepted(upload);
		await this.files.withLock(async () => {
			const songHash = await this.previousHash(user, record);
			await this.assertRoom(user, record, song.length);
			const newHash = await this.files.put(song);
			await this.surreal.query(
				surql`UPDATE ${record} MERGE ${{ songHash: newHash, songBytes: song.length }}`
			);
			if (songHash && songHash !== newHash) await this.files.removeUnlessShared(songHash, []);
		});
	}

	/** Refuses as `keep` would, for a level that may not be in the account yet. */
	async assertKeepable(user: Owner, record: RecordId, upload: Uint8Array): Promise<void> {
		const song = await this.accepted(upload);
		await this.assertRoom(user, record, song.length);
	}

	async load(user: Owner, record: RecordId): Promise<Uint8Array | undefined> {
		const hash = await this.previousHash(user, record);
		if (!hash) return undefined;
		await this.assertAllowed(hash);
		return this.files.get(hash);
	}

	/** Takes the song away from a level that stays. */
	async drop(record: RecordId): Promise<void> {
		await this.files.withLock(async () => {
			const level = await queryFirst<{ songHash?: string }>(
				this.surreal,
				surql`SELECT songHash FROM ${record}`
			);
			if (!level?.songHash) return;
			await this.files.removeUnlessShared(level.songHash, [record]);
			await this.surreal.query(surql`UPDATE ${record} SET songHash = NONE, songBytes = 0`);
		});
	}

	/** The files go first: after a failure, the levels still name what is left to delete. */
	async deleteLevels(records: RecordId[]): Promise<void> {
		await this.files.withLock(async () => {
			const hashes = await queryRows<string>(
				this.surreal,
				surql`SELECT VALUE songHash FROM ${records} WHERE songHash != NONE`
			);
			for (const hash of new Set(hashes)) {
				await this.files.removeUnlessShared(hash, records);
			}
			await this.surreal.query(surql`DELETE ${records}`);
		});
	}

	/** As it is stored: without tags. */
	private async accepted(upload: Uint8Array): Promise<Uint8Array> {
		const song = withoutSongTags(upload);
		if (!song) throw new RequestError(422, 'The song has to be an Ogg Vorbis file.');
		if (song.length > progressLimits.songBytes) {
			const limit = megabytes(progressLimits.songBytes);
			throw new RequestError(413, `Songs of up to ${limit} MB are kept in your account.`);
		}
		await this.assertAllowed(hashContent(song));
		return song;
	}

	private async assertAllowed(hash: string): Promise<void> {
		if (!(await this.isRefused(hash))) return;
		throw new RequestError(
			blockedSongStatus,
			'This song is blocked after a copyright notice, so your account does not keep it.'
		);
	}

	private async previousHash(user: Owner, record: RecordId): Promise<string | undefined> {
		const level = await queryFirst<{ songHash?: string }>(
			this.surreal,
			surql`SELECT songHash FROM ${record} WHERE owner = ${userRecord(user.id)}`
		);
		if (!level) throw new RequestError(404, 'There is no such level.');
		return level.songHash;
	}

	private async assertRoom(user: Owner, record: RecordId, bytes: number): Promise<void> {
		const sizes = await queryRows<number>(
			this.surreal,
			surql`SELECT VALUE songBytes FROM levelInProgress
				WHERE owner = ${userRecord(user.id)} AND id != ${record}`
		);
		const total = sizes.reduce((sum, size) => sum + size, bytes);
		if (total <= progressLimits.songBytesPerUser) return;
		const limit = megabytes(progressLimits.songBytesPerUser);
		throw new RequestError(507, `An account keeps up to ${limit} MB of songs.`);
	}
}
