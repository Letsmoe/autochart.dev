/** The kept versions of levels in progress in the database. */
import { RecordId, surql, type Surreal } from 'surrealdb';
import { queryRows } from '#lib/server/db/client.ts';
import { userRecord } from '#lib/server/levels/levelRecords.ts';
import { progressRecordOf } from '#lib/server/sharing/sharedRecords.ts';
import type { VersionReason, VersionSummary } from '#lib/shared/versions.ts';

type VersionRow = Omit<VersionSummary, 'createdAt' | 'name'> & {
	name?: string;
	createdAt: unknown;
	fingerprint: string;
};

export interface StoredVersionSummary extends VersionSummary {
	fingerprint: string;
}

export interface NewVersion {
	name: string;
	reason: VersionReason;
	content: Uint8Array;
	fingerprint: string;
	noteCount: number;
	createdAt: Date;
}

export function versionRecord(id: string): RecordId {
	return new RecordId('progressVersion', id);
}

function toSummary({ name = '', createdAt, ...row }: VersionRow): StoredVersionSummary {
	return { ...row, name, createdAt: new Date(String(createdAt)).getTime() };
}

/** Newest first. */
export async function listRecords(surreal: Surreal, levelId: string) {
	const rows = await queryRows<VersionRow>(
		surreal,
		surql`SELECT record::id(id) AS id, name, reason, createdAt, noteCount, contentBytes, fingerprint
			FROM progressVersion WHERE level = ${progressRecordOf(levelId)} ORDER BY createdAt DESC`
	);
	return rows.map(toSummary);
}

export async function createRecord(
	surreal: Surreal,
	ownerId: string,
	levelId: string,
	{ name, ...version }: NewVersion
): Promise<string> {
	const id = crypto.randomUUID().replaceAll('-', '');
	const content = {
		...version,
		name: name || undefined,
		contentBytes: version.content.length,
		level: progressRecordOf(levelId),
		owner: userRecord(ownerId)
	};
	await surreal.query(surql`CREATE ${versionRecord(id)} CONTENT ${content} RETURN NONE`);
	return id;
}

export async function deleteRecords(surreal: Surreal, ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await surreal.query(surql`DELETE ${ids.map(versionRecord)}`);
}

export async function deleteRecordsOfLevel(surreal: Surreal, levelId: string): Promise<void> {
	await surreal.query(surql`DELETE progressVersion WHERE level = ${progressRecordOf(levelId)}`);
}

/**
 * Deletes the oldest automatic versions of an account, until all of its versions take no more than `bytes`.
 * Resolves to what they take then.
 */
export async function limitVersionBytes(
	surreal: Surreal,
	ownerId: string,
	bytes: number
): Promise<number> {
	const rows = await queryRows<{ id: string; reason: VersionReason; contentBytes: number }>(
		surreal,
		surql`SELECT record::id(id) AS id, reason, contentBytes, createdAt FROM progressVersion
			WHERE owner = ${userRecord(ownerId)} ORDER BY createdAt`
	);
	let total = rows.reduce((sum, row) => sum + row.contentBytes, 0);
	const dropped: string[] = [];
	for (const row of rows.filter(({ reason }) => reason !== 'named')) {
		if (total <= bytes) break;
		total -= row.contentBytes;
		dropped.push(row.id);
	}
	await deleteRecords(surreal, dropped);
	return total;
}
