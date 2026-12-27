/** The visitor's own cut sounds, as audio files. They are kept in this browser and never sent anywhere. */
const databaseName = 'autochart-cut-sounds';
const storeName = 'sounds';
const soundsKey = 'cut';

function settled<Result>(request: IDBRequest<Result>): Promise<Result> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(new Error(String(request.error?.message)));
	});
}

async function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
	const opening = indexedDB.open(databaseName, 1);
	opening.onupgradeneeded = () => opening.result.createObjectStore(storeName);
	const database = await settled(opening);
	const transaction = database.transaction(storeName, mode);
	transaction.oncomplete = () => database.close();
	return transaction.objectStore(storeName);
}

/** Undefined without any. */
export async function storedCutSounds(): Promise<Uint8Array[] | undefined> {
	const store = await openStore('readonly');
	return settled(store.get(soundsKey) as IDBRequest<Uint8Array[] | undefined>);
}

export async function storeCutSounds(files: Uint8Array[]): Promise<void> {
	const store = await openStore('readwrite');
	await settled(store.put(files, soundsKey));
}

export async function removeCutSounds(): Promise<void> {
	const store = await openStore('readwrite');
	await settled(store.clear());
}
