/**
 * Versions kept in the browser: all of them without an account, and with one those that the account does not
 * have yet.
 */
import { versionLimits, type VersionSummary } from '#lib/shared/versions.ts';
import { thinnedOut } from '#lib/versions/thinning.ts';

export interface LocalVersion extends VersionSummary {
	levelId: string;
	fingerprint: string;
	content: Uint8Array;
}

const databaseName = 'autochart-versions';
const storeName = 'versions';
const levelIndex = 'levelId';

function settled<Result>(request: IDBRequest<Result>): Promise<Result> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(new Error(String(request.error?.message)));
	});
}

async function inStore<Result>(
	mode: IDBTransactionMode,
	work: (store: IDBObjectStore) => Promise<Result>
): Promise<Result> {
	const opening = indexedDB.open(databaseName, 1);
	opening.onupgradeneeded = () => {
		const store = opening.result.createObjectStore(storeName, { keyPath: 'id' });
		store.createIndex(levelIndex, levelIndex);
	};
	const database = await settled(opening);
	try {
		return await work(database.transaction(storeName, mode).objectStore(storeName));
	} finally {
		database.close();
	}
}

function ofLevel(store: IDBObjectStore, levelId: string): Promise<LocalVersion[]> {
	return settled(store.index(levelIndex).getAll(levelId) as IDBRequest<LocalVersion[]>);
}

/** Newest first. */
export async function listLocalVersions(levelId: string): Promise<LocalVersion[]> {
	const versions = await inStore('readonly', (store) => ofLevel(store, levelId));
	return versions.sort((first, second) => second.createdAt - first.createdAt);
}

function assertNamedRoom(versions: LocalVersion[]): void {
	const named = versions.filter(({ reason }) => reason === 'named');
	if (named.length < versionLimits.namedPerLevel) return;
	throw new Error('This level has too many named versions. Delete one first.');
}

/** An automatic version that holds the same as the newest one is left out. */
export async function addLocalVersion(version: LocalVersion): Promise<void> {
	const known = await listLocalVersions(version.levelId);
	if (version.reason === 'named') assertNamedRoom(known);
	if (version.reason !== 'named' && known[0]?.fingerprint === version.fingerprint) return;
	const dropped = thinnedOut([version, ...known]);
	await inStore('readwrite', async (store) => {
		const deleted = dropped.map((id) => settled(store.delete(id)));
		await Promise.all([settled(store.put(version)), ...deleted]);
	});
}

export async function removeLocalVersion(id: string): Promise<void> {
	await inStore('readwrite', (store) => settled(store.delete(id)));
}

export async function removeLocalVersionsOf(levelId: string): Promise<void> {
	const versions = await listLocalVersions(levelId);
	await inStore('readwrite', (store) =>
		Promise.all(versions.map(({ id }) => settled(store.delete(id))))
	);
}
