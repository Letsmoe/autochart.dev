/**
 * What accounts are working on in the editor, so that they find it on every device. The charts go into the
 * database with every change, the song into the storage once.
 */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { LevelError, readLevel, summarizeLevel, writeLevel } from '#lib/level/index.ts';
import type { Level } from '#lib/level/index.ts';
import { unzip } from '#lib/level/zip.ts';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import {
	isProgressId,
	progressLimits,
	progressPath,
	type LevelInProgress
} from '#lib/shared/levelsInProgress.ts';
import { isShared } from '#lib/server/sharing/sharedRecords.ts';
import { deleteRecordsOfLevel, limitVersionBytes } from '#lib/server/versions/versionRecords.ts';
import { userRecord } from './levelRecords';
import type { Owner, ProgressSongs } from './progressSongs';

export interface ProgressUpload {
	content: Uint8Array;
	cover: Uint8Array | undefined;
	publishedId: string;
	/** The revision the change was made to; 0 for a new level. */
	basedOn: number;
}

interface StoredContent {
	content: Uint8Array<ArrayBuffer>;
	revision: number;
	publishedId: string;
}

type ProgressRow = Omit<LevelInProgress, 'coverAddress' | 'editedAt' | 'publishedId'> & {
	publishedId?: string;
	hasCover: boolean;
	updatedAt: unknown;
};

const zipLimits = {
	archiveBytes: progressLimits.contentBytes,
	entries: levelLimits.files,
	entryBytes: progressLimits.unpackedBytes,
	totalBytes: progressLimits.unpackedBytes
};

function progressRecord(id: string): RecordId {
	if (!isProgressId(id)) throw new RequestError(404, 'There is no such level.');
	return new RecordId('levelInProgress', id);
}

function toListed({ hasCover, updatedAt, ...row }: ProgressRow): LevelInProgress {
	let coverAddress = '';
	if (hasCover) coverAddress = `${progressPath}/${row.id}/cover?revision=${row.revision}`;
	return {
		...row,
		publishedId: row.publishedId || '',
		editedAt: new Date(String(updatedAt)).getTime(),
		coverAddress
	};
}

function withoutSong(level: Level): Level {
	const cover = level.files.get(level.info.coverFileName);
	const files = new Map<string, Uint8Array>();
	if (cover) files.set(level.info.coverFileName, cover);
	return { ...level, files };
}

/** The level as it is stored, and what lists show of it. */
export async function storedForm(level: Level) {
	const { songName, songAuthorName, difficulties } = summarizeLevel(level);
	const content = await writeLevel(withoutSong(level));
	return {
		songName,
		songAuthorName,
		difficulties: difficulties.map(({ characteristic, name, notes }) => ({
			characteristic,
			name,
			notes
		})),
		content,
		contentBytes: content.length
	};
}

/** Written anew from what was read, so nothing hidden in the upload is kept. */
async function inspect(upload: Uint8Array) {
	try {
		unzip(upload, zipLimits);
		return await storedForm(await readLevel(upload));
	} catch (error) {
		if (error instanceof LevelError) throw new RequestError(422, error.message);
		throw error;
	}
}

async function fileOf(form: FormData, name: string, limit: number) {
	const file = form.get(name);
	if (!(file instanceof File) || file.size === 0) return undefined;
	if (file.size > limit) throw new RequestError(413, 'The level is too large to be kept here.');
	return new Uint8Array(await file.arrayBuffer());
}

function isJpeg(picture: Uint8Array): boolean {
	return picture[0] === 0xff && picture[1] === 0xd8 && picture[2] === 0xff;
}

export async function readProgressUpload(form: FormData): Promise<ProgressUpload> {
	const content = await fileOf(form, 'content', progressLimits.contentBytes);
	if (!content) throw new RequestError(400, 'Attach the level as a zip file.');
	const cover = await fileOf(form, 'cover', progressLimits.coverBytes);
	if (cover && !isJpeg(cover)) throw new RequestError(422, 'The small cover has to be a JPEG.');
	const publishedId = form.get('publishedId');
	const basedOn = Number(form.get('basedOn'));
	if (typeof publishedId !== 'string' || !/^[a-z0-9]{0,40}$/.test(publishedId)) {
		throw new RequestError(400, 'That is no published level.');
	}
	if (!Number.isInteger(basedOn) || basedOn < 0) {
		throw new RequestError(400, 'That is no revision.');
	}
	return { content, cover, publishedId, basedOn };
}

export class LevelsInProgress {
	constructor(
		private readonly surreal: Surreal,
		private readonly songs: ProgressSongs,
		/** Writes down what several people are changing at the moment. */
		private readonly bringUpToDate: (id: string) => Promise<void> = () => Promise.resolve()
	) {}

	/** Last edited first. */
	async list(userId: string): Promise<LevelInProgress[]> {
		const rows = await queryRows<ProgressRow>(
			this.surreal,
			surql`SELECT record::id(id) AS id, publishedId, songName, songAuthorName, difficulties,
				revision, songHash != NONE AS hasSong, cover != NONE AS hasCover, updatedAt
				FROM levelInProgress
				WHERE owner = ${userRecord(userId)} ORDER BY updatedAt DESC`
		);
		return rows.map(toListed);
	}

	/** Those of other accounts, whose names are given. The caller has checked who may see them. */
	async listShared(owners: ReadonlyMap<string, string>): Promise<LevelInProgress[]> {
		if (owners.size === 0) return [];
		const rows = await queryRows<ProgressRow>(
			this.surreal,
			surql`SELECT record::id(id) AS id, songName, songAuthorName, difficulties,
				revision, songHash != NONE AS hasSong, cover != NONE AS hasCover, updatedAt
				FROM ${[...owners.keys()].map(progressRecord)} ORDER BY updatedAt DESC`
		);
		return rows.map((row) => ({ ...toListed(row), ownerName: owners.get(row.id) }));
	}

	/** Resolves to the new revision. Refuses with 409 if the level has changed since `basedOn`. */
	async save(user: Owner, id: string, upload: ProgressUpload): Promise<number> {
		const record = progressRecord(id);
		const { cover, publishedId, basedOn } = upload;
		const inspected = await inspect(upload.content);
		await this.assertRoom(user, record, inspected.content.length);
		// Changes to a shared level come one by one, see `room.ts`
		if (await isShared(this.surreal, id)) this.refuseOutdated();
		const changes = {
			...inspected,
			cover,
			publishedId: publishedId || undefined,
			revision: basedOn + 1,
			updatedAt: new Date()
		};
		if (basedOn === 0) {
			await this.create(user, record, changes);
			return changes.revision;
		}
		const updated = await queryFirst(
			this.surreal,
			surql`UPDATE ${record} MERGE ${changes}
				WHERE owner = ${userRecord(user.id)} AND revision = ${basedOn} RETURN revision`
		);
		if (!updated) this.refuseOutdated();
		return changes.revision;
	}

	async content(user: Owner, id: string): Promise<StoredContent> {
		await this.bringUpToDate(id);
		const found = await queryFirst<{
			content: ArrayBuffer;
			revision: number;
			publishedId?: string;
		}>(
			this.surreal,
			surql`SELECT content, revision, publishedId FROM ${progressRecord(id)}
				WHERE owner = ${userRecord(user.id)}`
		);
		if (!found) throw new RequestError(404, 'There is no such level.');
		const { revision, publishedId = '' } = found;
		return { content: new Uint8Array(found.content), revision, publishedId };
	}

	async cover(user: Owner, id: string): Promise<Uint8Array | undefined> {
		const found = await queryFirst<{ cover?: ArrayBuffer }>(
			this.surreal,
			surql`SELECT cover FROM ${progressRecord(id)} WHERE owner = ${userRecord(user.id)}`
		);
		if (!found?.cover) return undefined;
		return new Uint8Array(found.cover);
	}

	async keepSong(user: Owner, id: string, song: Uint8Array): Promise<void> {
		await this.songs.keep(user, progressRecord(id), song);
	}

	async assertSongKeepable(user: Owner, id: string, song: Uint8Array): Promise<void> {
		await this.songs.assertKeepable(user, progressRecord(id), song);
	}

	async song(user: Owner, id: string): Promise<Uint8Array | undefined> {
		return this.songs.load(user, progressRecord(id));
	}

	async dropSong(id: string): Promise<void> {
		await this.songs.drop(progressRecord(id));
	}

	/** The level stays. */
	async dropVersions(id: string): Promise<void> {
		await deleteRecordsOfLevel(this.surreal, id);
	}

	async remove(user: Owner, id: string): Promise<void> {
		const record = progressRecord(id);
		const owned = await this.recordsOf(user.id);
		if (owned.some((other) => other.equals(record))) await this.songs.deleteLevels([record]);
	}

	/** For the deletion of an account. */
	async removeAllOf(userId: string): Promise<void> {
		await this.songs.deleteLevels(await this.recordsOf(userId));
	}

	private async recordsOf(userId: string): Promise<RecordId[]> {
		return queryRows<RecordId>(
			this.surreal,
			surql`SELECT VALUE id FROM levelInProgress WHERE owner = ${userRecord(userId)}`
		);
	}

	private async assertRoom(user: Owner, record: RecordId, bytes: number): Promise<void> {
		const sizes = await queryRows<number>(
			this.surreal,
			surql`SELECT VALUE contentBytes FROM levelInProgress
				WHERE owner = ${userRecord(user.id)} AND id != ${record}`
		);
		const total = sizes.reduce((sum, size) => sum + size, bytes);
		if (await this.fitsBesideVersions(user, progressLimits.contentBytesPerUser - total)) return;
		const megabytes = progressLimits.contentBytesPerUser / 1_000_000;
		throw new RequestError(
			507,
			`An account keeps up to ${megabytes} MB of unfinished levels. Delete one to have this one kept.`
		);
	}

	/** Old automatic versions make way for levels. */
	private async fitsBesideVersions(user: Owner, room: number): Promise<boolean> {
		if (room < 0) return false;
		return (await limitVersionBytes(this.surreal, user.id, room)) <= room;
	}

	private async create(user: Owner, record: RecordId, changes: object): Promise<void> {
		const owner = userRecord(user.id);
		const owned = await this.recordsOf(user.id);
		if (owned.length >= progressLimits.levelsPerUser) {
			throw new RequestError(
				507,
				`An account keeps up to ${progressLimits.levelsPerUser} unfinished levels. Delete one to have this one kept.`
			);
		}
		if (await queryFirst(this.surreal, surql`SELECT id FROM ${record}`)) this.refuseOutdated();
		await this.surreal.query(surql`CREATE ${record} CONTENT ${{ ...changes, owner }}`);
	}

	private refuseOutdated(): never {
		throw new RequestError(409, 'This level was changed somewhere else.');
	}
}
