/**
 * Changes to shared levels that the server has not confirmed, kept in the browser until it has. The server knows
 * which ones it has by the number of the browser tab and of the change, so sending them once more does no harm.
 */
import type { SentChange } from '#lib/sharing/session.ts';
import { deliveryOf, sendMessage } from './liveConnection';

export interface UnsentChanges {
	/** Of the browser tab they were made in. */
	client: string;
	levelId: string;
	/** Of the account that made them. */
	userId: string;
	changes: SentChange[];
}

const databaseName = 'autochart-unsent-changes';
const storeName = 'changes';
/** Whoever may no longer edit the level cannot send them at all. */
const hopelessStatuses = [403, 404];

function settled<Result>(request: IDBRequest<Result>): Promise<Result> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(new Error(String(request.error?.message)));
	});
}

async function inStore<Result>(
	mode: IDBTransactionMode,
	work: (store: IDBObjectStore) => IDBRequest<Result>
): Promise<Result> {
	const opening = indexedDB.open(databaseName, 1);
	opening.onupgradeneeded = () => {
		opening.result.createObjectStore(storeName, { keyPath: 'client' });
	};
	const database = await settled(opening);
	try {
		return await settled(work(database.transaction(storeName, mode).objectStore(storeName)));
	} finally {
		database.close();
	}
}

export async function keepUnsent(unsent: UnsentChanges): Promise<void> {
	if (unsent.changes.length === 0) {
		await inStore('readwrite', (store) => store.delete(unsent.client));
		return;
	}
	await inStore('readwrite', (store) => store.put(unsent));
}

async function sendAgain({ client, levelId, changes }: UnsentChanges): Promise<void> {
	const response = await sendMessage(levelId, { client, changes });
	const isDone = deliveryOf(response) !== 'failed' || hopelessStatuses.includes(response.status);
	if (isDone) {
		await inStore('readwrite', (store) => store.delete(client));
	}
}

/** Sends what was left over when a browser tab was closed without a connection. */
export async function sendUnsent(userId: string): Promise<void> {
	const kept = await inStore('readonly', (store) => store.getAll() as IDBRequest<UnsentChanges[]>);
	for (const unsent of kept.filter((candidate) => candidate.userId === userId)) {
		await sendAgain(unsent);
	}
}
