/** The fingerprints of all songs on the site, and which of them are the same recording. */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows, retryOnConflict } from '#lib/server/db/client.ts';
import { isSameRecording, searchTerms } from './fingerprint';

export interface NewSong {
	/** Of the song's file. */
	hash: string;
	name: string;
	artist: string;
	durationSeconds: number;
	fingerprint: Uint32Array;
}

/** The songs that share the most with a new one are compared, far more than ever were the same. */
const mostCompared = 300;
const loadedAtOnce = 50;

export function songRecord(hash: string): RecordId {
	return new RecordId('song', hash);
}

/** The songs with these hashes and all others with the same recording. */
export async function withSameRecordings(surreal: Surreal, hashes: string[]): Promise<string[]> {
	const others = await queryRows<string[]>(
		surreal,
		surql`SELECT VALUE sameAs FROM ${hashes.map(songRecord)}`
	);
	return [...new Set([...hashes, ...others.flat()])];
}

export interface SongLevel {
	id: string;
	title: string;
	ownerId: string;
	ownerName: string;
	/** Whether a moderator or a notice took it away already. */
	down: boolean;
}

export async function levelsWithSongs(surreal: Surreal, hashes: string[]): Promise<SongLevel[]> {
	return queryRows<SongLevel>(
		surreal,
		surql`SELECT record::id(id) AS id, title, record::id(owner) AS ownerId,
			owner.name AS ownerName, moderation != 'visible' OR takenDown AS down
			FROM level WHERE songHash IN ${hashes}`
	);
}

export class SongLibrary {
	constructor(private readonly surreal: Surreal) {}

	/** The hashes of all known songs with the same recording. */
	async findSame(fingerprint: Uint32Array): Promise<string[]> {
		const candidates = await this.findCandidates(fingerprint);
		const same: string[] = [];
		for (let start = 0; start < candidates.length; start += loadedAtOnce) {
			const hashes = candidates.slice(start, start + loadedAtOnce);
			same.push(...(await this.compare(fingerprint, hashes)));
		}
		return same;
	}

	/** `sameAs` is what `findSame` found. Adding a known song again changes nothing. */
	async add(song: NewSong, sameAs: string[]): Promise<void> {
		const record = songRecord(song.hash);
		if (await queryFirst(this.surreal, surql`SELECT id FROM ${record}`)) return;
		const { hash, name, artist, durationSeconds } = song;
		const { buffer, byteOffset, byteLength } = song.fingerprint;
		const fingerprint = new Uint8Array(buffer, byteOffset, byteLength);
		const terms = searchTerms(song.fingerprint).map((term) => ({ term, song: hash }));
		await this.surreal.query(surql`INSERT INTO songTerm ${terms}`);
		await this.surreal.query(
			surql`CREATE ${record} CONTENT ${{ name, artist, durationSeconds, fingerprint, sameAs }}`
		);
		await this.surreal.query(surql`UPDATE ${sameAs.map(songRecord)} SET sameAs += ${hash}`);
	}

	/** Forgets a song no level, open level, notice or block refers to. */
	async removeIfUnused(hash: string): Promise<void> {
		if (await this.isUsed(hash)) return;
		await this.surreal.query(surql`DELETE ${songRecord(hash)}`);
		await this.surreal.query(surql`DELETE songTerm WHERE song = ${hash}`);
		await retryOnConflict(async () => {
			await this.surreal.query(
				surql`UPDATE song SET sameAs -= ${hash} WHERE sameAs CONTAINS ${hash}`
			);
		});
	}

	private async isUsed(hash: string): Promise<boolean> {
		const uses = [
			surql`SELECT id FROM levelVersion WHERE songHash = ${hash} LIMIT 1`,
			surql`SELECT id FROM openLevel WHERE songHash = ${hash} LIMIT 1`,
			surql`SELECT id FROM takedownNotice WHERE songHashes CONTAINS ${hash} LIMIT 1`,
			surql`SELECT id FROM ${songRecord(hash)} WHERE blockedAt != NONE`
		];
		for (const use of uses) {
			if (await queryFirst(this.surreal, use)) return true;
		}
		return false;
	}

	private async findCandidates(fingerprint: Uint32Array): Promise<string[]> {
		const found = await queryRows<{ song: string }>(
			this.surreal,
			surql`SELECT song, count() AS shared FROM songTerm WHERE term IN ${searchTerms(fingerprint)}
				GROUP BY song ORDER BY shared DESC LIMIT ${mostCompared}`
		);
		return found.map(({ song }) => song);
	}

	private async compare(fingerprint: Uint32Array, hashes: string[]): Promise<string[]> {
		const songs = await queryRows<{ hash: string; fingerprint: ArrayBuffer }>(
			this.surreal,
			surql`SELECT record::id(id) AS hash, fingerprint FROM ${hashes.map(songRecord)}`
		);
		return songs
			.filter((song) => isSameRecording(fingerprint, new Uint32Array(song.fingerprint)))
			.map((song) => song.hash);
	}
}
