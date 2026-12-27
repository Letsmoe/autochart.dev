/** The visitor's own stages and sounds. They are kept in this browser and never sent anywhere. */
import { registerStageModel } from '../stages/stageModel';
import { readStagePack, type PackedCutSounds, type PackedStage } from './format';

const databaseName = 'autochart-stage-packs';
const databaseVersion = 2;
const stageStore = 'stages';
const soundStore = 'sounds';
const cutSoundsKey = 'cut';

const registrations = new Map<string, () => void>();
let installing: Promise<void> | undefined;

function settled<Result>(request: IDBRequest<Result>): Promise<Result> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(new Error(String(request.error?.message)));
	});
}

function createStores(database: IDBDatabase): void {
	if (!database.objectStoreNames.contains(stageStore)) {
		database.createObjectStore(stageStore, { keyPath: 'environmentName' });
	}
	if (!database.objectStoreNames.contains(soundStore)) {
		database.createObjectStore(soundStore);
	}
}

async function openStore(name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
	const opening = indexedDB.open(databaseName, databaseVersion);
	opening.onupgradeneeded = () => createStores(opening.result);
	const database = await settled(opening);
	const transaction = database.transaction(name, mode);
	transaction.oncomplete = () => database.close();
	return transaction.objectStore(name);
}

function register(stage: PackedStage): void {
	const { environmentName } = stage;
	const unregister = registerStageModel(environmentName, async () => {
		const { packedStageModel } = await import('./model');
		return packedStageModel(stage);
	});
	registrations.set(environmentName, unregister);
}

async function registerStored(): Promise<void> {
	const store = await openStore(stageStore, 'readonly');
	const stored = await settled(store.getAll() as IDBRequest<PackedStage[]>);
	stored.forEach(register);
}

/** Puts the stored stages to use, once per visit; answers with their environments. */
export async function installStagePacks(): Promise<string[]> {
	if (installing === undefined) {
		installing = registerStored();
	}
	await installing;
	return [...registrations.keys()];
}

/** The cut sounds of the visitor's last pack that had any. */
export async function storedCutSounds(): Promise<PackedCutSounds | undefined> {
	const store = await openStore(soundStore, 'readonly');
	return settled(store.get(cutSoundsKey) as IDBRequest<PackedCutSounds | undefined>);
}

export async function storeCutSounds(cutSounds: PackedCutSounds): Promise<void> {
	const store = await openStore(soundStore, 'readwrite');
	await settled(store.put(cutSounds, cutSoundsKey));
}

export async function removeCutSounds(): Promise<void> {
	const store = await openStore(soundStore, 'readwrite');
	await settled(store.clear());
}

export async function importStagePack(file: Blob): Promise<string[]> {
	await installStagePacks();
	const { stages, cutSounds } = readStagePack(new Uint8Array(await file.arrayBuffer()));
	const store = await openStore(stageStore, 'readwrite');
	await Promise.all(stages.map((stage) => settled(store.put(stage))));
	if (cutSounds !== undefined) {
		await storeCutSounds(cutSounds);
	}
	stages.forEach(register);
	return [...registrations.keys()];
}

export async function removeStagePacks(): Promise<void> {
	for (const name of [stageStore, soundStore]) {
		const store = await openStore(name, 'readwrite');
		await settled(store.clear());
	}
	registrations.forEach((unregister) => unregister());
	registrations.clear();
}
