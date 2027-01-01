/**
 * The levels being edited, kept in the browser. Songs and covers are large and change seldom, so they are
 * kept apart, and so is what a list shows.
 */
import { summarizeLevel, withAllLists, type Level } from '#lib/level/index.ts';
import type { LevelInProgress } from '#lib/shared/levelsInProgress.ts';
import type { SongState } from './progressSong';
import { smallCoverOf } from './smallCover';
import { removeLocalVersionsOf } from './versions/localVersions';

/** What a list shows of a draft, and how far the account knows it. */
export interface DraftSummary extends Omit<LevelInProgress, 'coverAddress' | 'hasSong'> {
	cover: Blob | undefined;
	/** Of the song in the account; this browser always has it. */
	song: SongState;
	/** Of the account the level is kept in, or empty. */
	accountId: string;
	/** Whether there are changes the account does not have. */
	changed: boolean;
}

export interface Draft extends DraftSummary {
	level: Level;
}

/** What the editor knows of a draft. The rest follows from it or stays as it is. */
export type DraftContent = Pick<Draft, 'id' | 'level' | 'publishedId'>;

const databaseName = 'autochart-levels-in-progress';
const storeNames = ['summaries', 'levels', 'files'] as const;
type Stores = Record<(typeof storeNames)[number], IDBObjectStore>;

/** By the draft's id, to write files only when they are others. */
const storedFiles = new Map<string, Level['files']>();

function settled<Result>(request: IDBRequest<Result>): Promise<Result> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(new Error(String(request.error?.message)));
	});
}

function completed(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		const fail = () => reject(new Error(String(transaction.error?.message)));
		transaction.oncomplete = () => resolve();
		transaction.onerror = fail;
		transaction.onabort = fail;
	});
}

/** `work` may only await requests to the stores: the transaction ends when none is left. */
async function inTransaction<Result>(
	mode: IDBTransactionMode,
	work: (stores: Stores) => Promise<Result>
): Promise<Result> {
	const opening = indexedDB.open(databaseName, 1);
	opening.onupgradeneeded = () => {
		storeNames.forEach((name) => opening.result.createObjectStore(name));
	};
	const database = await settled(opening);
	try {
		const transaction = database.transaction(storeNames, mode);
		const done = completed(transaction);
		const stores = Object.fromEntries(
			storeNames.map((name) => [name, transaction.objectStore(name)])
		) as Stores;
		const [result] = await Promise.all([work(stores), done]);
		return result;
	} finally {
		database.close();
	}
}

function summaryIn({ summaries }: Stores, id: string): Promise<DraftSummary | undefined> {
	return settled(summaries.get(id) as IDBRequest<DraftSummary | undefined>);
}

async function put(stores: Stores, draft: Draft): Promise<void> {
	const { level, ...summary } = draft;
	const { files, ...charts } = level;
	const requests = [stores.summaries.put(summary, draft.id), stores.levels.put(charts, draft.id)];
	if (storedFiles.get(draft.id) !== files) {
		requests.push(stores.files.put(files, draft.id));
	}
	await Promise.all(requests.map(settled));
}

/** Writes a draft as it is given. */
export async function putDraft(draft: Draft): Promise<void> {
	await inTransaction('readwrite', (stores) => put(stores, draft));
	storedFiles.set(draft.id, draft.level.files);
}

/** Takes over what was edited. `changed` is false for what the account has already. */
export async function saveDraft(
	{ id, level, publishedId }: DraftContent,
	changed = true
): Promise<void> {
	const { songName, songAuthorName, difficulties } = summarizeLevel(level);
	const cover = await smallCoverOf(level);
	await inTransaction('readwrite', async (stores) => {
		const known = await summaryIn(stores, id);
		await put(stores, {
			revision: 0,
			accountId: '',
			song: 'missing',
			...known,
			id,
			level,
			publishedId,
			songName,
			songAuthorName,
			difficulties: difficulties.map(({ characteristic, name, notes }) => ({
				characteristic,
				name,
				notes
			})),
			cover,
			editedAt: Date.now(),
			changed
		});
	});
	storedFiles.set(id, level.files);
}

async function filesIn({ files }: Stores, id: string): Promise<Level['files'] | undefined> {
	return settled(files.get(id) as IDBRequest<Level['files'] | undefined>);
}

/** Who has the draft's files at hand passes them as `knownFiles`; reading them takes long. */
export async function loadDraft(
	id: string,
	knownFiles?: Level['files']
): Promise<Draft | undefined> {
	const draft = await inTransaction('readonly', async (stores) => {
		const [summary, charts, files] = await Promise.all([
			summaryIn(stores, id),
			settled(stores.levels.get(id) as IDBRequest<Omit<Level, 'files'> | undefined>),
			knownFiles || filesIn(stores, id)
		]);
		if (summary === undefined || charts === undefined || files === undefined) {
			return undefined;
		}
		const difficulties = charts.difficulties.map(withAllLists);
		return { ...summary, level: { ...charts, difficulties, files } };
	});
	if (draft !== undefined) {
		storedFiles.set(id, draft.level.files);
	}
	return draft;
}

export async function listDrafts(): Promise<DraftSummary[]> {
	return inTransaction('readonly', ({ summaries }) =>
		settled(summaries.getAll() as IDBRequest<DraftSummary[]>)
	);
}

/** Notes that the account has the draft as it was edited at `editedAt`. */
export async function markKept(
	id: string,
	kept: { revision: number; accountId: string; editedAt: number }
): Promise<void> {
	await inTransaction('readwrite', async (stores) => {
		const known = await summaryIn(stores, id);
		if (known === undefined) {
			return;
		}
		const { revision, accountId, editedAt } = kept;
		const changed = known.editedAt !== editedAt;
		await settled(stores.summaries.put({ ...known, revision, accountId, changed }, id));
	});
}

/** Notes whether the account has the draft's song. */
export async function markSong(id: string, song: SongState): Promise<void> {
	await inTransaction('readwrite', async (stores) => {
		const known = await summaryIn(stores, id);
		if (known === undefined) {
			return;
		}
		await settled(stores.summaries.put({ ...known, song }, id));
	});
}

export async function removeDraft(id: string): Promise<void> {
	storedFiles.delete(id);
	await inTransaction('readwrite', (stores) =>
		Promise.all(storeNames.map((name) => settled(stores[name].delete(id))))
	);
	await removeLocalVersionsOf(id);
}
