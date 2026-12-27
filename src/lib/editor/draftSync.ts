/**
 * Keeps levels in progress in the visitor's account as well. A change goes to the server with the revision it
 * was made to; if the server has a newer one by then, the change becomes a level of its own. The song is
 * large and stays the same, so it goes there by itself and only once.
 */
import { readLevel, writeLevel, type Level } from '#lib/level/index.ts';
import { songOf } from '#lib/preview/levelChoice.ts';
import {
	newProgressId,
	progressPath,
	publishedIdHeader,
	revisionHeader,
	type LevelInProgress
} from '#lib/shared/levelsInProgress.ts';
import {
	listDrafts,
	loadDraft,
	markKept,
	markSong,
	putDraft,
	removeDraft,
	type Draft,
	type DraftSummary
} from './draftStore';
import { loadSong, messageOf, sendSong, type SongState } from './progressSong';

/** `copied` names the level that the change became, `songMessage` tells why the song was not kept. */
export type PushOutcome =
	{ kind: 'kept'; songMessage: string } | { kind: 'signedOut' } | { kind: 'copied'; id: string };

export interface ListedLevel extends LevelInProgress {
	/** Whether this browser or the account has the level's song. */
	hasSong: boolean;
	/** Whether the account has it. */
	inAccount: boolean;
}

export interface ProgressList {
	/** Empty for a visitor without an account. */
	accountId: string;
	levels: ListedLevel[];
}

function addressOf(id: string): string {
	return `${progressPath}/${encodeURIComponent(id)}`;
}

function withoutSong(level: Level): Level {
	const files = new Map(level.files);
	files.delete(level.info.songFileName);
	return { ...level, files };
}

async function formOf(draft: Draft): Promise<FormData> {
	const archive = await writeLevel(withoutSong(draft.level));
	const form = new FormData();
	form.set('content', new Blob([archive as BlobPart], { type: 'application/zip' }));
	if (draft.cover !== undefined) form.set('cover', draft.cover);
	form.set('publishedId', draft.publishedId);
	form.set('basedOn', String(draft.revision));
	return form;
}

/** The original goes back to what the account has as soon as it is opened. */
async function copyOf(draft: Draft): Promise<string> {
	const id = newProgressId();
	const copied = { ...draft, id, revision: 0, accountId: '', changed: true };
	await putDraft({ ...copied, song: 'missing' });
	await markKept(draft.id, draft);
	return id;
}

/**
 * Sends what the account does not have yet. Throws an error with a message for the visitor. `files` are the
 * level's, if they are at hand.
 */
export async function pushDraft(id: string, files?: Level['files']): Promise<PushOutcome> {
	const draft = await loadDraft(id, files);
	if (draft === undefined) return { kind: 'kept', songMessage: '' };
	if (draft.changed) {
		const outcome = await pushCharts(draft);
		if (outcome.kind !== 'kept') return outcome;
	}
	if (draft.song === 'kept' || draft.song === 'refused') return { kind: 'kept', songMessage: '' };
	const { state, message } = await sendSong(id, draft.level);
	await markSong(id, state);
	return { kind: 'kept', songMessage: message };
}

async function pushCharts(draft: Draft): Promise<PushOutcome> {
	const { id } = draft;
	const response = await fetch(addressOf(id), { method: 'PUT', body: await formOf(draft) });
	if (response.status === 401 || response.status === 403) return { kind: 'signedOut' };
	if (response.status === 409) return { kind: 'copied', id: await copyOf(draft) };
	if (!response.ok) throw new Error(await messageOf(response));
	const { revision, accountId } = (await response.json()) as {
		revision: number;
		accountId: string;
	};
	await markKept(id, { revision, accountId, editedAt: draft.editedAt });
	return { kind: 'kept', songMessage: '' };
}

/** Without a connection, a list is what the browser has. */
async function accountLevels(): Promise<{ accountId: string; levels: LevelInProgress[] }> {
	try {
		const response = await fetch(progressPath);
		if (response.ok) {
			return (await response.json()) as { accountId: string; levels: LevelInProgress[] };
		}
	} catch (failure) {
		console.warn('The levels of the account could not be loaded', failure);
	}
	return { accountId: '', levels: [] };
}

/** Several people may share a browser: with an account, one does not see the levels of others. */
function isVisibleTo(accountId: string, draft: DraftSummary): boolean {
	return accountId === '' || draft.accountId === '' || draft.accountId === accountId;
}

function listed({ cover, ...draft }: DraftSummary, inAccount: boolean): ListedLevel {
	let coverAddress = '';
	if (cover !== undefined) coverAddress = URL.createObjectURL(cover);
	return { ...draft, coverAddress, hasSong: true, inAccount };
}

/**
 * Everything the visitor is working on, last edited first. The addresses of covers from the browser are to
 * be revoked, see `releaseCovers`.
 */
export async function listProgress(): Promise<ProgressList> {
	const [{ accountId, levels }, drafts] = await Promise.all([accountLevels(), listDrafts()]);
	const kept = new Map(levels.map((level) => [level.id, level]));
	const visible = drafts.filter((draft) => isVisibleTo(accountId, draft));
	const isDeletedElsewhere = (draft: DraftSummary) =>
		accountId !== '' && draft.accountId !== '' && !draft.changed && !kept.has(draft.id);
	await Promise.all(visible.filter(isDeletedElsewhere).map((draft) => removeDraft(draft.id)));

	const result = new Map<string, ListedLevel>();
	const local = new Set(drafts.map((draft) => draft.id));
	for (const level of levels) {
		const hasSong = level.hasSong || local.has(level.id);
		result.set(level.id, { ...level, hasSong, inAccount: true });
	}
	for (const draft of visible.filter((candidate) => !isDeletedElsewhere(candidate))) {
		if (draft.changed || !kept.has(draft.id)) {
			result.set(draft.id, listed(draft, kept.has(draft.id)));
		}
	}
	const sorted = [...result.values()].sort((first, second) => second.editedAt - first.editedAt);
	return { accountId, levels: sorted };
}

export function releaseCovers(levels: ListedLevel[]): void {
	levels
		.filter(({ coverAddress }) => coverAddress.startsWith('blob:'))
		.forEach(({ coverAddress }) => URL.revokeObjectURL(coverAddress));
}

/** Sends everything made without a connection or before signing in. Resolves to whether there was any. */
export async function pushUnsent(accountId: string): Promise<boolean> {
	if (accountId === '') return false;
	const drafts = await listDrafts();
	const isUnsent = (draft: DraftSummary) => draft.changed || draft.song === 'missing';
	const unsent = drafts.filter((draft) => isUnsent(draft) && isVisibleTo(accountId, draft));
	for (const draft of unsent) {
		await pushDraft(draft.id);
	}
	return unsent.length > 0;
}

/** The newest version of a level in progress. Its song is missing if neither side has it. */
export async function openProgress(id: string): Promise<Draft> {
	const local = await loadDraft(id);
	if (local?.changed) return local;
	let response: Response | undefined;
	try {
		response = await fetch(addressOf(id));
	} catch (failure) {
		console.warn('The level could not be loaded from the account', failure);
	}
	if (response === undefined || !response.ok) {
		if (local !== undefined) return local;
		throw new Error('This level could not be found. Sign in if you made it on another device.');
	}
	const revision = Number(response.headers.get(revisionHeader));
	if (local !== undefined && local.revision >= revision) return local;
	return takeOver(id, response, local);
}

async function takeOver(id: string, response: Response, local: Draft | undefined): Promise<Draft> {
	const level = await readLevel(new Uint8Array(await response.arrayBuffer()));
	const localSong = local && songOf(local.level);
	const song = localSong || (await loadSong(id));
	if (song !== undefined) level.files.set(level.info.songFileName, song);
	let songState: SongState = 'kept';
	if (localSong !== undefined) songState = local?.song || 'missing';
	if (song === undefined) songState = 'missing';
	const { accountId } = await accountLevels();
	const draft: Draft = {
		id,
		level,
		accountId,
		song: songState,
		publishedId: response.headers.get(publishedIdHeader) || '',
		revision: Number(response.headers.get(revisionHeader)),
		songName: level.info.songName,
		songAuthorName: level.info.songAuthorName,
		difficulties: [],
		cover: local?.cover,
		editedAt: Date.now(),
		changed: false
	};
	await putDraft(draft);
	return draft;
}

/** Deletes it here and in the account. */
export async function deleteProgress(id: string): Promise<void> {
	const response = await fetch(addressOf(id), { method: 'DELETE' });
	const isSignedOut = response.status === 401 || response.status === 403;
	if (!response.ok && !isSignedOut) throw new Error(await messageOf(response));
	await removeDraft(id);
}
