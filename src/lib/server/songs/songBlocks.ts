/** Songs nobody may upload, and what an admin sees about them. */
import { surql, type DateTime, type Surreal } from 'surrealdb';
import { assertImpartial } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { findLevel } from '#lib/server/levels/levelRecords.ts';
import { logDecision, type Decision } from '#lib/server/moderation/moderation.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { standingStatuses } from '#lib/server/takedowns/types.ts';
import { levelsWithSongs, songRecord, withSameRecordings, type SongLevel } from './songLibrary';

interface SongRow {
	hash: string;
	name: string;
	artist: string;
	durationSeconds: number;
	blockedAt?: DateTime;
	blockReason?: string;
}

export interface KnownSong {
	hash: string;
	name: string;
	artist: string;
	durationSeconds: number;
	/** ISO 8601, if a moderator blocked it. */
	blockedAt?: string;
	blockReason: string;
	/** Whether a copyright notice stands against a level with this very file. */
	hasNotice: boolean;
	/** All with the same recording. */
	levels: SongLevel[];
}

async function hashesUnderNotice(surreal: Surreal): Promise<Set<string>> {
	const hashes = await queryRows<string[]>(
		surreal,
		surql`SELECT VALUE songHashes FROM takedownNotice WHERE status IN ${standingStatuses}`
	);
	return new Set(hashes.flat());
}

export async function describeSongs(surreal: Surreal, hashes: string[]): Promise<KnownSong[]> {
	const underNotice = await hashesUnderNotice(surreal);
	const rows = await queryRows<SongRow>(
		surreal,
		surql`SELECT record::id(id) AS hash, name, artist, durationSeconds, blockedAt, blockReason
			FROM ${hashes.map(songRecord)}`
	);
	return Promise.all(
		rows.map(async ({ blockedAt, blockReason, ...song }) => ({
			...song,
			blockedAt: blockedAt?.toISOString(),
			blockReason: blockReason || '',
			hasNotice: underNotice.has(song.hash),
			levels: await levelsWithSongs(surreal, await withSameRecordings(surreal, [song.hash]))
		}))
	);
}

/** Every song uploads are refused with, whether by a notice or a moderator. */
export async function listStruckSongs(surreal: Surreal): Promise<KnownSong[]> {
	const blocked = await queryRows<string>(
		surreal,
		surql`SELECT VALUE record::id(id) FROM song WHERE blockedAt != NONE`
	);
	const hashes = new Set([...blocked, ...(await hashesUnderNotice(surreal))]);
	const songs = await describeSongs(surreal, [...hashes]);
	return songs.sort((first, second) => first.name.localeCompare(second.name));
}

async function levelsSharing(surreal: Surreal, songHash: string): Promise<SongLevel[]> {
	return levelsWithSongs(surreal, await withSameRecordings(surreal, [songHash]));
}

/** A block, or lifting one, decides on every level with the recording. */
async function assertNoneOwn(surreal: Surreal, decision: Decision, songHash: string) {
	for (const { ownerId } of await levelsSharing(surreal, songHash)) {
		assertImpartial(decision.admin, ownerId);
	}
}

/** Blocks the song of the level `decision.targetId` in every version of it. Returns all levels with it. */
export async function blockSongOfLevel(surreal: Surreal, decision: Decision): Promise<SongLevel[]> {
	const level = await findLevel(surreal, decision.targetId);
	if (!level) throw new RequestError(404, 'There is no such level.');
	await assertNoneOwn(surreal, decision, level.songHash);
	const updated = await queryFirst(
		surreal,
		surql`UPDATE ${songRecord(level.songHash)} SET blockedAt = time::now(),
			blockedBy = ${decision.admin.id}, blockReason = ${decision.note}`
	);
	if (!updated) throw new RequestError(409, 'The files of this level are already deleted.');
	const label = [level.songAuthorName, level.songName].filter(Boolean).join(' – ');
	await surreal.query(logDecision(decision, 'block song', label));
	return levelsSharing(surreal, level.songHash);
}

/** `decision.targetId` is the hash of the song. A notice against it keeps standing. */
export async function unblockSong(surreal: Surreal, decision: Decision): Promise<void> {
	await assertNoneOwn(surreal, decision, decision.targetId);
	const updated = await queryFirst<{ name: string }>(
		surreal,
		surql`UPDATE ${songRecord(decision.targetId)}
			SET blockedAt = NONE, blockedBy = NONE, blockReason = NONE`
	);
	if (!updated) throw new RequestError(404, 'There is no such song.');
	await surreal.query(logDecision(decision, 'unblock song', updated.name));
}
