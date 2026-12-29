/** Levels in progress on their way to and from linked headsets, which hand them over with their songs. */
import { LevelError, readLevel, writeLevel, type Level } from '#lib/level/index.ts';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import { levelLimits, unzip } from '#lib/level/zip.ts';
import type { LevelsInProgress } from '#lib/server/levels/levelsInProgress.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { thumbnailOf } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import type { HeadsetLevel } from '#lib/shared/headsets.ts';
import { progressLimits, type LevelInProgress } from '#lib/shared/levelsInProgress.ts';
import { fingerprintOf } from './headsetSongs';
import type { HeadsetOwner } from './headsets';

interface Upload {
	/** The level without its song, as a zip. */
	content: Uint8Array;
	song: Uint8Array;
	cover: Uint8Array | undefined;
}

async function readUpload(archive: Uint8Array): Promise<Level> {
	if (archive.length > levelLimits.archiveBytes) {
		throw new RequestError(413, 'The level is too large to be kept here.');
	}
	try {
		return await readLevel(archive);
	} catch (error) {
		if (error instanceof LevelError) throw new RequestError(422, error.message);
		throw error;
	}
}

/** The small picture that lists show; a level does without it. */
async function listCover(cover: Uint8Array | undefined): Promise<Uint8Array | undefined> {
	if (!cover) return undefined;
	try {
		const small = await thumbnailOf(cover);
		if (small.length > progressLimits.coverBytes) return undefined;
		return small;
	} catch (error) {
		if (error instanceof ToolFailure) return undefined;
		throw error;
	}
}

async function splitUpload(level: Level): Promise<Upload> {
	const files = new Map(level.files);
	const song = files.get(level.info.songFileName);
	if (!song) throw new RequestError(422, 'Attach the song of the level.');
	files.delete(level.info.songFileName);
	return {
		content: await writeLevel({ ...level, files }),
		song,
		cover: await listCover(files.get(level.info.coverFileName))
	};
}

/** The files of a level in one form, however its zip was written. */
async function rewrittenFiles(content: Uint8Array): Promise<Map<string, Uint8Array>> {
	return unzip(await writeLevel(await readLevel(content)));
}

async function isSameLevel(first: Uint8Array, second: Uint8Array): Promise<boolean> {
	const [files, others] = await Promise.all([rewrittenFiles(first), rewrittenFiles(second)]);
	if (files.size !== others.size) return false;
	return [...files].every(([name, content]) => {
		const other = others.get(name);
		return other !== undefined && Buffer.from(content).equals(other);
	});
}

/** Going by the names and note counts of the difficulties. */
function holdsAllOf(whole: LevelInProgress, part: LevelInProgress): boolean {
	return part.difficulties.every(({ characteristic, name, notes }) =>
		whole.difficulties.some(
			(other) =>
				other.characteristic === characteristic && other.name === name && other.notes === notes
		)
	);
}

export class HeadsetLevels {
	constructor(
		private readonly levels: LevelsInProgress,
		/** Whether a notice or a moderator stands against the recording. */
		private readonly isRefused: (fingerprint: Uint32Array) => Promise<boolean>,
		/** Keeps a version of the level as it is, before the headset overwrites it. */
		private readonly keepVersion: (id: string) => Promise<void> = () => Promise.resolve()
	) {}

	async list(ownerId: string): Promise<HeadsetLevel[]> {
		const levels = await this.levels.list(ownerId);
		return levels.map(({ id, revision, songName, songAuthorName, hasSong }) => ({
			id,
			revision,
			songName,
			songAuthorName,
			hasSong
		}));
	}

	/** The whole level as one zip, with its song. */
	async archive(owner: HeadsetOwner, id: string) {
		const { content, revision } = await this.levels.content(owner, id);
		const song = await this.levels.song(owner, id);
		if (!song) throw new RequestError(404, 'The account does not have the song of this level.');
		await this.assertAllowed(song);
		const level = await readLevel(content);
		level.files.set(level.info.songFileName, song);
		return { archive: await writeLevel(level), revision };
	}

	/**
	 * Takes a new level, or a change based on a revision; resolves to the level's revision. An upload that
	 * the account has already, as after a lost answer, is not refused as outdated.
	 */
	async save(
		owner: HeadsetOwner,
		id: string,
		basedOn: number,
		archive: Uint8Array
	): Promise<number> {
		if (!Number.isInteger(basedOn) || basedOn < 0) {
			throw new RequestError(400, 'That is no revision.');
		}
		const upload = await splitUpload(await readUpload(archive));
		await this.assertAllowed(upload.song);
		const stored = (await this.levels.list(owner.id)).find((level) => level.id === id);
		if (stored && stored.revision !== basedOn) return this.confirmSaved(owner, stored, upload);
		await this.levels.assertSongKeepable(owner, id, upload.song);
		if (stored) await this.keepVersion(id);
		const revision = await this.levels.save(owner, id, {
			content: upload.content,
			cover: upload.cover,
			publishedId: stored?.publishedId || '',
			basedOn
		});
		await this.keepSong(owner, id, upload.song, basedOn === 0);
		return revision;
	}

	/**
	 * Removes a level that the headset made a part of another one. Refused with 409 if anything would be lost:
	 * if it was changed since the revision, is linked to a published level, or is not a part of the other.
	 */
	async removeMerged(
		owner: HeadsetOwner,
		id: string,
		revision: number,
		into: string
	): Promise<void> {
		const levels = await this.levels.list(owner.id);
		const merged = levels.find((level) => level.id === id);
		if (!merged) return;
		const whole = levels.find((level) => level.id === into && level.id !== id);
		const isUntouched = merged.revision === revision && !merged.publishedId;
		if (!whole || !isUntouched || !holdsAllOf(whole, merged)) {
			throw new RequestError(409, 'This level is not a part of the other one.');
		}
		await this.levels.remove(owner, id);
	}

	/** A new level that did not get its song is removed again. */
	private async keepSong(owner: HeadsetOwner, id: string, song: Uint8Array, isNew: boolean) {
		try {
			await this.levels.keepSong(owner, id, song);
		} catch (error) {
			if (isNew) await this.levels.remove(owner, id);
			throw error;
		}
	}

	private async confirmSaved(owner: HeadsetOwner, stored: LevelInProgress, upload: Upload) {
		const { content, revision } = await this.levels.content(owner, stored.id);
		const song = await this.levels.song(owner, stored.id);
		const isSameSong = !song || hashContent(song) === hashContent(this.untagged(upload.song));
		if (!isSameSong || !(await isSameLevel(content, upload.content))) {
			throw new RequestError(409, 'This level was changed somewhere else.');
		}
		if (!song) await this.levels.keepSong(owner, stored.id, upload.song);
		return revision;
	}

	private untagged(song: Uint8Array): Uint8Array {
		return withoutSongTags(song) || song;
	}

	private async assertAllowed(song: Uint8Array): Promise<void> {
		if (!(await this.isRefused(await fingerprintOf(song)))) return;
		throw new RequestError(
			blockedSongStatus,
			'This song is blocked after a copyright notice, so your account does not keep it.'
		);
	}
}
