/**
 * Uploads are checked before anything is stored. Changes to files run one at a time: files are shared by
 * hash, so none may be removed while another upload is storing it.
 */
import { surql, type RecordId, type Surreal } from 'surrealdb';
import type { LevelSummary } from '#lib/level/index.ts';
import type { SessionUser } from '#lib/server/auth/guards.ts';
import { queryFirst, queryRows, retryOnConflict } from '#lib/server/db/client.ts';
import { settleReports } from '#lib/server/moderation/settleReports.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { SongLibrary, withSameRecordings, type NewSong } from '#lib/server/songs/songLibrary.ts';
import { findStageMakers } from '#lib/server/stages/stageCredits.ts';
import type { Staydown } from '#lib/server/takedowns/staydown.ts';
import type { BlobStorage } from '#lib/server/storage/blobStorage.ts';
import { createLock } from '#lib/server/storage/lock.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import type { Admission, EntryContent } from '#lib/server/challenges/challenges.ts';
import { isOwner } from './access';
import { mayUploadInBulk } from './bulkUploads';
import { inspectArchive, type LevelArchive } from './levelArchive';
import type { LevelDetails } from './levelInput';
import { findLevel, levelRecord, userRecord, type LevelRow } from './levelRecords';
import type { LevelUses } from './levelUses';
import { keepsAiLabel, type RemixSource, type RemixSourceFinder } from './remixSources';

/** The account that a new level belongs to. */
type LevelOwner = Pick<SessionUser, 'id' | 'name'>;

/** What a version of a level refers to. */
interface VersionFiles {
	archiveHash: string;
	songHash: string;
	coverHash?: string;
}

interface StoredVersion extends VersionFiles {
	id: RecordId;
}

interface StoredArchive extends VersionFiles {
	summary: LevelSummary;
	aiGenerated: boolean;
	archiveSize: number;
	stageMakers?: RecordId[];
	uses: LevelUses;
}

function newLevelId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

function searchText(details: LevelDetails, summary: LevelSummary): string {
	return [
		details.title,
		summary.songName,
		summary.songAuthorName,
		summary.levelAuthorName,
		...details.tags
	].join(' ');
}

function archiveFields(stored: StoredArchive) {
	const { summary, aiGenerated, archiveHash, archiveSize, songHash, coverHash, uses } = stored;
	return {
		aiGenerated,
		songName: summary.songName,
		songAuthorName: summary.songAuthorName,
		levelAuthorName: summary.levelAuthorName,
		beatsPerMinute: summary.beatsPerMinute,
		durationSeconds: summary.durationSeconds,
		environmentName: summary.environmentName,
		difficulties: summary.difficulties,
		archiveHash,
		archiveSize,
		songHash,
		coverHash,
		...uses
	};
}

interface RemixFields {
	remixOf?: RecordId;
	aiGenerated?: boolean;
}

/** What being a remix adds to a level. */
function remixFields(source: RemixSource | undefined, content: LevelArchive): RemixFields {
	if (!source) return {};
	const fields: RemixFields = { remixOf: source.original };
	if (keepsAiLabel(source, content.charts)) fields.aiGenerated = true;
	return fields;
}

/** What others add to the publishing and changing of levels. */
export interface LevelHooks {
	/** Throws if the level may not get these files. */
	beforeReplace?: (id: string, content: EntryContent) => Promise<void>;
	/** Called when a level becomes public for the first time. */
	onFirstPublished?: (id: string) => Promise<void>;
	/** Tells which remix an upload is; without it, none is taken for one. */
	findRemixSource?: RemixSourceFinder;
}

const noHooks: Required<LevelHooks> = {
	beforeReplace: () => Promise.resolve(),
	onFirstPublished: () => Promise.resolve(),
	findRemixSource: () => Promise.resolve(undefined)
};

/** For a new record, which gets no field where there is nobody to name. */
function makerFields({ stageMakers }: StoredArchive) {
	if (!stageMakers) return {};
	return { stageMakers };
}

/** Publishing, changing and deleting levels, together with their files. */
export class LevelService {
	private readonly hooks: Required<LevelHooks>;
	private readonly withFileLock = createLock();
	private readonly songs: SongLibrary;

	constructor(
		private readonly surreal: Surreal,
		private readonly storage: BlobStorage,
		private readonly staydown: Staydown,
		/** Called before the records of a level are deleted. */
		private readonly beforeDelete: (id: string) => Promise<void> = () => Promise.resolve(),
		hooks: LevelHooks = {}
	) {
		this.songs = new SongLibrary(surreal);
		this.hooks = { ...noHooks, ...hooks };
	}

	/** `archive` is the level as it was uploaded, `progressId` the level in progress it is from. */
	async publish(
		owner: LevelOwner,
		details: LevelDetails,
		archive: Uint8Array,
		admission?: Admission,
		progressId = ''
	): Promise<string> {
		await this.assertBelowLevelLimit(owner);
		const content = await inspectArchive(archive, owner.name);
		return this.withFileLock(async () => {
			// Others of the same account may have been published during the inspection
			await this.assertBelowLevelLimit(owner);
			admission?.check(content);
			const stored = await this.store(owner, content);
			const source = await this.remixSourceFor(owner, content, progressId);
			const id = newLevelId();
			await this.createLevel(id, owner, details, stored, remixFields(source, content));
			await this.addVersion(id, 1, stored);
			await admission?.record(id);
			return id;
		});
	}

	async replace(
		user: SessionUser,
		id: string,
		details: LevelDetails,
		archive: Uint8Array,
		admission?: Admission,
		progressId = ''
	): Promise<void> {
		await this.ownedLevel(user, id);
		const content = await inspectArchive(archive, user.name);
		await this.withFileLock(async () => {
			// Read again: it may have been replaced or taken down during the inspection
			const level = await this.ownedLevel(user, id);
			await this.hooks.beforeReplace(id, content);
			admission?.check(content);
			const stored = await this.store(user, content, id);
			const versionNumber = level.versionNumber + 1;
			const source = await this.remixSourceFor(user, content, progressId, level);
			const changes = {
				...archiveFields(stored),
				...remixFields(source, content),
				...this.detailFields(details, stored.summary),
				stageMakers: stored.stageMakers,
				versionNumber
			};
			await this.updateLevel(id, changes);
			await this.addVersion(id, versionNumber, stored);
			await this.pruneVersions(id, versionNumber - levelLimits.versionsKept);
			await admission?.record(id);
		});
	}

	/** Runs while no files of levels change. */
	whileLocked<Result>(run: () => Promise<Result>): Promise<Result> {
		return this.withFileLock(run);
	}

	/** Takes the files of a level away for good; the level stays as a record. */
	async purgeFiles(id: string): Promise<void> {
		await this.withFileLock(async () => {
			await this.removeVersions(id);
			await this.surreal.query(surql`UPDATE ${levelRecord(id)} SET filesPurged = true`);
		});
	}

	/** After a block that may have been the last reason to know the song. */
	async forgetSongIfUnused(hash: string): Promise<void> {
		await this.withFileLock(() => this.songs.removeIfUnused(hash));
	}

	/** Checks a song as if it was published. `keep` has to store what refers to it. */
	async admitSong(
		owner: Pick<LevelOwner, 'id'>,
		song: NewSong,
		keep: () => Promise<void>
	): Promise<void> {
		await this.withFileLock(async () => {
			await this.addSong(owner, song);
			await keep();
		});
	}

	private async addSong(owner: Pick<LevelOwner, 'id'>, song: NewSong): Promise<void> {
		const sameSongs = await this.songs.findSame(song.fingerprint);
		await this.staydown.assertAllowed(owner.id, [song.hash, ...sameSongs]);
		await this.songs.add(song, sameSongs);
	}

	/** Whether an upload with this song file would be refused, as far as its hash can tell. */
	isSongRefused(hash: string): Promise<boolean> {
		return this.isAnySongRefused([hash]);
	}

	async isAnySongRefused(hashes: string[]): Promise<boolean> {
		return this.staydown.isRefused(await withSameRecordings(this.surreal, hashes));
	}

	/** The same for a song by its sound, whatever its file looks like. */
	async isRecordingRefused(fingerprint: Uint32Array): Promise<boolean> {
		return this.staydown.isRefused(await this.songs.findSame(fingerprint));
	}

	async changeDetails(user: SessionUser, id: string, details: LevelDetails): Promise<void> {
		const level = await this.ownedLevel(user, id);
		const summary: LevelSummary = level;
		await this.updateLevel(id, this.detailFields(details, summary));
	}

	/** The level a user may change. Others get the same answer as for a level that does not exist. */
	async ownedLevel(user: SessionUser, id: string): Promise<LevelRow> {
		const level = await findLevel(this.surreal, id);
		if (!level || !isOwner(level, user)) {
			throw new RequestError(404, 'There is no such level among yours.');
		}
		if (level.takenDown) {
			throw new RequestError(403, 'This level is taken down after a notice.');
		}
		if (level.moderation === 'removed') {
			throw new RequestError(403, 'This level was removed by a moderator.');
		}
		return level;
	}

	async delete(user: SessionUser, id: string): Promise<void> {
		const level = await findLevel(this.surreal, id);
		if (!level || !isOwner(level, user)) {
			throw new RequestError(404, 'There is no such level among yours.');
		}
		await this.withFileLock(() => this.deleteRecords(id));
	}

	/** Levels and the name on reports, for the deletion of an account. */
	async removeUserContent(userId: string): Promise<void> {
		const user = userRecord(userId);
		const levelIds = await queryRows<string>(
			this.surreal,
			surql`SELECT VALUE record::id(id) FROM level WHERE owner = ${user}`
		);
		for (const id of levelIds) {
			await this.withFileLock(() => this.deleteRecords(id));
		}
		await this.surreal.query(
			surql`UPDATE report SET reporter = NONE, contactAddress = NONE WHERE reporter = ${user}`
		);
		await this.surreal.query(surql`DELETE strike WHERE userId = ${userId}`);
	}

	/** For all levels of an account at once. */
	async allowRemixes(owner: LevelOwner): Promise<void> {
		await retryOnConflict(async () => {
			await this.surreal.query(
				surql`UPDATE level SET remixAllowed = true WHERE owner = ${userRecord(owner.id)}`
			);
		});
	}

	async countDownload(id: string): Promise<void> {
		const record = levelRecord(id);
		await retryOnConflict(async () => {
			await this.surreal.query(surql`UPDATE ${record} SET downloadCount += 1`);
		});
	}

	/** A level that is a remix stays one of the same original. */
	private async remixSourceFor(
		owner: LevelOwner,
		content: LevelArchive,
		progressId: string,
		level?: LevelRow
	): Promise<RemixSource | undefined> {
		const { charts, song } = content;
		const songHashes = await withSameRecordings(this.surreal, [song.hash]);
		const upload = { charts, songHashes, progressId };
		return this.hooks.findRemixSource(owner.id, upload, level?.remixOf);
	}

	private detailFields(details: LevelDetails, summary: LevelSummary) {
		return { ...details, searchText: searchText(details, summary) };
	}

	private async assertBelowLevelLimit(owner: LevelOwner): Promise<void> {
		if (await mayUploadInBulk(this.surreal, owner.id)) return;
		const levels = await queryRows(
			this.surreal,
			surql`SELECT VALUE id FROM level WHERE owner = ${userRecord(owner.id)}`
		);
		if (levels.length >= levelLimits.levelsPerUser) {
			throw new RequestError(409, `An account holds up to ${levelLimits.levelsPerUser} levels.`);
		}
	}

	/** `levelId` is that of the level which gets a new version. */
	private async store(
		user: LevelOwner,
		content: LevelArchive,
		levelId?: string
	): Promise<StoredArchive> {
		const { summary, aiGenerated, archive, song, thumbnail, uses } = content;
		await this.addSong(user, song);
		return {
			summary,
			aiGenerated,
			stageMakers: await findStageMakers(this.surreal, uses.usedStages, user.id, levelId),
			uses,
			archiveHash: await this.storage.put(archive),
			archiveSize: archive.length,
			songHash: song.hash,
			coverHash: thumbnail && (await this.storage.put(thumbnail))
		};
	}

	private async createLevel(
		id: string,
		owner: LevelOwner,
		details: LevelDetails,
		stored: StoredArchive,
		remix: RemixFields
	): Promise<void> {
		const content = {
			...archiveFields(stored),
			...remix,
			...this.detailFields(details, stored.summary),
			...makerFields(stored),
			owner: userRecord(owner.id),
			versionNumber: 1
		};
		await this.surreal.query(
			surql`CREATE ${levelRecord(id)} CONTENT ${{ ...content, updatedAt: new Date() }}`
		);
		await this.markPublished(id);
	}

	private async updateLevel(id: string, changes: object): Promise<void> {
		await this.surreal.query(
			surql`UPDATE ${levelRecord(id)} MERGE ${{ ...changes, updatedAt: new Date() }}`
		);
		await this.markPublished(id);
	}

	/** "New" sorts by the first time a level became public. */
	private async markPublished(id: string): Promise<void> {
		const published = await queryRows(
			this.surreal,
			surql`UPDATE ${levelRecord(id)} SET publishedAt = time::now()
				WHERE visibility = 'public' AND publishedAt = NONE RETURN VALUE id`
		);
		if (published.length > 0) await this.announce(id);
	}

	/** The level is published already, so a failure here must not fail the upload. */
	private async announce(id: string): Promise<void> {
		try {
			await this.hooks.onFirstPublished(id);
		} catch (error) {
			console.error('Followers could not be told about a level', error);
		}
	}

	private async addVersion(id: string, number: number, stored: StoredArchive): Promise<void> {
		const { archiveHash, archiveSize, songHash, coverHash } = stored;
		const version = {
			level: levelRecord(id),
			number,
			archiveHash,
			archiveSize,
			songHash,
			coverHash
		};
		await this.surreal.query(surql`CREATE levelVersion CONTENT ${version}`);
	}

	/** The new version is already stored. What cannot be deleted now goes with the next one or the level. */
	private async pruneVersions(id: string, newestToDrop: number): Promise<void> {
		try {
			await this.removeVersions(id, newestToDrop);
		} catch (error) {
			console.error('Old versions of a level could not be deleted', error);
		}
	}

	/** The files go first: after a failure, the versions still name what is left to delete. */
	private async removeVersions(id: string, newest = Number.MAX_SAFE_INTEGER): Promise<void> {
		const versions = await queryRows<StoredVersion>(
			this.surreal,
			surql`SELECT id, archiveHash, coverHash, songHash FROM levelVersion
				WHERE level = ${levelRecord(id)} AND number <= ${newest}`
		);
		if (versions.length === 0) return;
		const versionIds = versions.map((version) => version.id);
		const files = versions.flatMap(({ archiveHash, coverHash }) => [archiveHash, coverHash]);
		for (const hash of new Set(files)) {
			if (hash) await this.removeFileUnlessShared(hash, versionIds);
		}
		await this.surreal.query(surql`DELETE ${versionIds}`);
		for (const hash of new Set(versions.map((version) => version.songHash))) {
			await this.songs.removeIfUnused(hash);
		}
	}

	private async deleteRecords(id: string): Promise<void> {
		const record = levelRecord(id);
		await this.beforeDelete(id);
		await this.removeVersions(id);
		await this.surreal.query(surql`DELETE levelRating WHERE level = ${record}`);
		await this.surreal.query(surql`DELETE levelComment WHERE level = ${record}`);
		await this.surreal.query(settleReports('level', record, { outcome: 'deleted' }));
		await this.surreal.query(surql`DELETE ${record}`);
	}

	/** Keeps a file that a version other than the given ones refers to. */
	private async removeFileUnlessShared(hash: string, versionIds: RecordId[]): Promise<void> {
		const otherVersion = await queryFirst(
			this.surreal,
			surql`SELECT id FROM levelVersion
				WHERE (archiveHash = ${hash} OR coverHash = ${hash}) AND id NOT IN ${versionIds} LIMIT 1`
		);
		if (otherVersion) return;
		await this.storage.remove(hash);
	}
}
