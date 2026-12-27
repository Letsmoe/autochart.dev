/** Songs an account keeps for its headsets. They stay as they were uploaded: the mod reads their tags. */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { AccountSongFiles } from '#lib/server/songs/accountSongFiles.ts';
import { songExtension } from '#lib/server/songs/audioFormat.ts';
import { listenTo } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import { headsetLimits, type HeadsetSong } from '#lib/shared/headsets.ts';

interface StoredSong {
	fileHash: string;
	extension: string;
	fingerprint: ArrayBuffer;
}

interface SongFile {
	content: Uint8Array | undefined;
	extension: string;
}

const megabyte = 1_000_000;

function songRecord(id: string): RecordId {
	if (!/^[a-z0-9]{8,40}$/.test(id)) throw new RequestError(404, 'There is no such song.');
	return new RecordId('headsetSong', id);
}

/** It becomes the name of a file on the headset. */
function storedName(fileName: string): string {
	const name = fileName
		.replace(/\.[a-z0-9]{2,4}$/i, '')
		.replace(/[\p{Cc}\p{Cf}/\\:*?"<>|]/gu, ' ')
		.replace(/\s+/g, ' ')
		.replace(/^[. ]+/, '')
		.slice(0, headsetLimits.nameLength)
		.trim();
	return name || 'Song';
}

export async function fingerprintOf(song: Uint8Array): Promise<Uint32Array> {
	try {
		return (await listenTo(song)).fingerprint;
	} catch (error) {
		if (!(error instanceof ToolFailure)) throw error;
		throw new RequestError(422, 'This file holds no sound that can be read.');
	}
}

export class HeadsetSongs {
	constructor(
		private readonly surreal: Surreal,
		private readonly files: AccountSongFiles,
		/** Whether a notice or a moderator stands against the recording. */
		private readonly isRefused: (fingerprint: Uint32Array) => Promise<boolean>
	) {}

	/** The oldest first, so that a headset fetches them in the order they were added. */
	async list(ownerId: string): Promise<HeadsetSong[]> {
		const songs = await queryRows<HeadsetSong & { addedAt: unknown }>(
			this.surreal,
			surql`SELECT record::id(id) AS id, name, extension, fileBytes AS bytes, fileHash AS sha256, addedAt
				FROM headsetSong WHERE owner = ${userRecord(ownerId)} ORDER BY addedAt`
		);
		return songs.map(({ id, name, extension, bytes, sha256 }) => ({
			id,
			name,
			extension,
			bytes,
			sha256
		}));
	}

	/** Resolves to the song's id. A file the account already has is not added again. */
	async add(ownerId: string, fileName: string, song: Uint8Array): Promise<string> {
		if (song.length > headsetLimits.songBytes) {
			const limit = headsetLimits.songBytes / megabyte;
			throw new RequestError(413, `A song may have up to ${limit} MB.`);
		}
		const extension = songExtension(song);
		if (!extension) {
			throw new RequestError(422, 'Choose an MP3, OGG, FLAC, WAV or M4A file.');
		}
		const known = await this.findFile(ownerId, hashContent(song));
		if (known) return known;
		const fingerprint = await fingerprintOf(song);
		await this.assertAllowed(fingerprint);
		const details = { name: storedName(fileName), extension, fingerprint };
		return this.files.withLock(() => this.store(ownerId, details, song));
	}

	async file(ownerId: string, id: string): Promise<SongFile> {
		const song = await this.find(ownerId, id);
		await this.assertAllowed(new Uint32Array(song.fingerprint));
		return { content: await this.files.get(song.fileHash), extension: song.extension };
	}

	async remove(ownerId: string, id: string): Promise<void> {
		await this.find(ownerId, id);
		await this.delete([songRecord(id)]);
	}

	/** For the deletion of an account. */
	async removeAllOf(ownerId: string): Promise<void> {
		await this.delete(
			await queryRows<RecordId>(
				this.surreal,
				surql`SELECT VALUE id FROM headsetSong WHERE owner = ${userRecord(ownerId)}`
			)
		);
	}

	private async store(
		ownerId: string,
		details: { name: string; extension: string; fingerprint: Uint32Array },
		song: Uint8Array
	): Promise<string> {
		// The same file may have been added while this one was listened to
		const known = await this.findFile(ownerId, hashContent(song));
		if (known) return known;
		await this.assertRoom(ownerId, song.length);
		const { buffer, byteOffset, byteLength } = details.fingerprint;
		const id = crypto.randomUUID().replaceAll('-', '');
		const content = {
			...details,
			owner: userRecord(ownerId),
			fingerprint: new Uint8Array(buffer, byteOffset, byteLength),
			fileHash: await this.files.put(song),
			fileBytes: song.length
		};
		await this.surreal.query(surql`CREATE ${songRecord(id)} CONTENT ${content}`);
		return id;
	}

	/** The files go first: after a failure, the records still name what is left to delete. */
	private async delete(records: RecordId[]): Promise<void> {
		await this.files.withLock(async () => {
			const hashes = await queryRows<string>(
				this.surreal,
				surql`SELECT VALUE fileHash FROM ${records}`
			);
			for (const hash of new Set(hashes)) {
				await this.files.removeUnlessShared(hash, records);
			}
			await this.surreal.query(surql`DELETE ${records}`);
		});
	}

	private async find(ownerId: string, id: string): Promise<StoredSong> {
		const song = await queryFirst<StoredSong>(
			this.surreal,
			surql`SELECT fileHash, extension, fingerprint FROM ${songRecord(id)}
				WHERE owner = ${userRecord(ownerId)}`
		);
		if (!song) throw new RequestError(404, 'There is no such song.');
		return song;
	}

	private async findFile(ownerId: string, fileHash: string): Promise<string | undefined> {
		return queryFirst<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM headsetSong
				WHERE owner = ${userRecord(ownerId)} AND fileHash = ${fileHash}`
		);
	}

	private async assertAllowed(fingerprint: Uint32Array): Promise<void> {
		if (!(await this.isRefused(fingerprint))) return;
		throw new RequestError(
			blockedSongStatus,
			'This song is blocked after a copyright notice, so your account does not keep it.'
		);
	}

	private async assertRoom(ownerId: string, bytes: number): Promise<void> {
		const songs = await this.list(ownerId);
		if (songs.length >= headsetLimits.songs) {
			throw new RequestError(
				507,
				`An account keeps up to ${headsetLimits.songs} songs for headsets. Remove one first.`
			);
		}
		const total = songs.reduce((sum, song) => sum + song.bytes, bytes);
		if (total <= headsetLimits.totalBytes) return;
		const limit = headsetLimits.totalBytes / megabyte;
		throw new RequestError(507, `An account keeps up to ${limit} MB of songs for headsets.`);
	}
}
