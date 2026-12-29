/**
 * Where remixes come from. The server notes it down when a remix is started, so that what a browser sends
 * while publishing decides neither the origin nor the label for generated levels.
 */
import { surql, type RecordId } from 'surrealdb';
import {
	changedShare,
	handmadeShareNeeded,
	packObjects,
	unpackObjects,
	type GeneratedObject
} from '#lib/level/authorship.ts';
import { queryRows, type Queryable } from '#lib/server/db/client.ts';
import { userRecord } from './levelRecords';

/** From this share of copied objects on, an upload with the same song is taken for the remix. */
const copiedShareNeeded = 0.1;

export interface RemixSource {
	original: RecordId;
	progressId: string;
	songHash: string;
	aiGenerated: boolean;
	charts: GeneratedObject[][];
}

/** What is known of the level that is being published. */
export interface RemixUpload {
	charts: GeneratedObject[][];
	/** Of the song and of all other files with the same recording. */
	songHashes: string[];
	/** Of the level in progress the browser says it publishes; may be empty. */
	progressId: string;
}

type StoredSource = Omit<RemixSource, 'charts'> & { charts: number[][] };

export async function noteRemixSource(
	database: Queryable,
	ownerId: string,
	source: RemixSource
): Promise<void> {
	const content = {
		...source,
		owner: userRecord(ownerId),
		charts: source.charts.map(packObjects)
	};
	await database.query(surql`CREATE remixSource CONTENT ${content}`);
}

export async function removeRemixSourcesOf(database: Queryable, ownerId: string): Promise<void> {
	await database.query(surql`DELETE remixSource WHERE owner = ${userRecord(ownerId)}`);
}

async function sourcesOf(database: Queryable, ownerId: string): Promise<RemixSource[]> {
	const rows = await queryRows<StoredSource>(
		database,
		surql`SELECT original, progressId, songHash, aiGenerated, charts FROM remixSource
			WHERE owner = ${userRecord(ownerId)}`
	);
	return rows.map((row) => ({ ...row, charts: row.charts.map(unpackObjects) }));
}

function isSourceOf(source: RemixSource, upload: RemixUpload): boolean {
	const hasSameSong = upload.songHashes.includes(source.songHash);
	const sharesNotes = changedShare(upload.charts, source.charts) <= 1 - copiedShareNeeded;
	if (source.progressId === upload.progressId) return hasSameSong || sharesNotes;
	return hasSameSong && sharesNotes;
}

/** For a level that is not known to be a remix yet. */
async function findNewSource(
	database: Queryable,
	ownerId: string,
	upload: RemixUpload
): Promise<RemixSource | undefined> {
	const sources = await sourcesOf(database, ownerId);
	const matching = sources.filter((source) => isSourceOf(source, upload));
	const named = matching.find((source) => source.progressId === upload.progressId);
	return named || matching[0];
}

/** For a new version of a remix. */
async function findSourceFor(
	database: Queryable,
	ownerId: string,
	originalId: RecordId
): Promise<RemixSource | undefined> {
	const sources = await sourcesOf(database, ownerId);
	return sources.find((source) => String(source.original) === String(originalId));
}

/** `originalId` is the one of a level that is a remix already. */
export type RemixSourceFinder = (
	ownerId: string,
	upload: RemixUpload,
	originalId?: RecordId
) => Promise<RemixSource | undefined>;

export function remixSourceFinder(database: Queryable): RemixSourceFinder {
	return (ownerId, upload, originalId) => {
		if (originalId) return findSourceFor(database, ownerId, originalId);
		return findNewSource(database, ownerId, upload);
	};
}

/** A remix of a generated level keeps its label until a tenth of it differs from the copy. */
export function keepsAiLabel(source: RemixSource, charts: GeneratedObject[][]): boolean {
	return source.aiGenerated && changedShare(charts, source.charts) < handmadeShareNeeded;
}
