/** Shared levels in the database: a snapshot and the changes since. */
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryFirst, queryRows } from '#lib/server/db/client.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { isProgressId } from '#lib/shared/levelsInProgress.ts';
import type { Operation } from '#lib/sharing/operations.ts';
import { packLevel, unpackLevel, type SharedLevel } from '#lib/sharing/sharedLevel.ts';
import type { TempoChange } from '#lib/sharing/tempoCatchUp.ts';

const compress = promisify(gzip);
const decompress = promisify(gunzip);
/** Of a snapshot, unpacked. */
const mostBytes = 200_000_000;

export interface Snapshot {
	content: Uint8Array;
	revision: number;
	/** The last revision that was written into the level in progress. */
	savedRevision: number;
	/** By the browser tab: the last change of it that was looked at. */
	handled: Record<string, number>;
	tempoChanges: TempoChange[];
}

export interface StoredChange {
	revision: number;
	client: string;
	sequence: number;
	operations: Operation[];
}

export function progressRecordOf(id: string): RecordId {
	if (!isProgressId(id)) throw new RequestError(404, 'There is no such level.');
	return new RecordId('levelInProgress', id);
}

export function sharedRecord(id: string): RecordId {
	if (!isProgressId(id)) throw new RequestError(404, 'There is no such level.');
	return new RecordId('sharedLevel', id);
}

/** `characters` is the length of the JSON before it was compressed. */
export async function packedContent(shared: SharedLevel) {
	const text = JSON.stringify(packLevel(shared));
	return { content: new Uint8Array(await compress(text)), characters: text.length };
}

export async function unpackedContent(content: Uint8Array) {
	const bytes = await decompress(content, { maxOutputLength: mostBytes });
	const text = bytes.toString('utf8');
	return { shared: unpackLevel(JSON.parse(text)), characters: text.length };
}

export async function isShared(surreal: Surreal, id: string): Promise<boolean> {
	return (await queryFirst(surreal, surql`SELECT id FROM ${sharedRecord(id)}`)) !== undefined;
}

export async function loadSnapshot(surreal: Surreal, id: string): Promise<Snapshot | undefined> {
	const row = await queryFirst<Omit<Snapshot, 'content'> & { snapshot: ArrayBuffer }>(
		surreal,
		surql`SELECT snapshot, revision, savedRevision, handled, tempoChanges FROM ${sharedRecord(id)}`
	);
	if (!row) return undefined;
	const { snapshot, ...rest } = row;
	return { ...rest, content: new Uint8Array(snapshot) };
}

/** Those after the snapshot, in their order. */
export async function loadChanges(
	surreal: Surreal,
	id: string,
	revision: number
): Promise<StoredChange[]> {
	const rows = await queryRows<Omit<StoredChange, 'operations'> & { operations: string }>(
		surreal,
		surql`SELECT revision, client, sequence, operations FROM sharedLevelChange
			WHERE level = ${progressRecordOf(id)} AND revision > ${revision} ORDER BY revision`
	);
	return rows.map(({ operations, ...row }) => ({
		...row,
		operations: JSON.parse(operations) as Operation[]
	}));
}

export async function storeChange(
	surreal: Surreal,
	id: string,
	{ operations, ...change }: StoredChange
): Promise<void> {
	const content = {
		...change,
		level: progressRecordOf(id),
		operations: JSON.stringify(operations)
	};
	await surreal.query(surql`CREATE sharedLevelChange CONTENT ${content} RETURN NONE`);
}

/** The changes that the snapshot has are only deleted once it is stored. */
export async function storeSnapshot(
	surreal: Surreal,
	id: string,
	{ content, ...rest }: Snapshot
): Promise<void> {
	const { revision, savedRevision, handled, tempoChanges } = rest;
	await surreal.query(
		surql`UPDATE ${sharedRecord(id)} SET snapshot = ${content}, revision = ${revision},
			savedRevision = ${savedRevision}, handled = ${handled}, tempoChanges = ${tempoChanges}
			RETURN NONE`
	);
	await surreal.query(
		surql`DELETE sharedLevelChange
			WHERE level = ${progressRecordOf(id)} AND revision <= ${rest.revision} RETURN NONE`
	);
}
