/**
 * Versions wherever they are. A new one goes into the browser first and from there into the account, so that
 * none is lost without a connection.
 */
import { readLevel, recordIfGenerated, type Level } from '#lib/level/index.ts';
import {
	publishedVersionsPath,
	versionsPath,
	type VersionReason,
	type VersionSummary
} from '#lib/shared/versions.ts';
import { fingerprintOf, noteCountOf, packVersion, unpackVersion } from '#lib/versions/content.ts';
import { messageOf } from '../progressSong';
import {
	addLocalVersion,
	listLocalVersions,
	removeLocalVersion,
	type LocalVersion
} from './localVersions';

export interface VersionEntry {
	key: string;
	/** What it is called in lists. */
	label: string;
	createdAt: number;
	/** Unknown for published ones. */
	noteCount: number | undefined;
	load: () => Promise<Level>;
	/** Only for those somebody named. */
	remove: (() => Promise<void>) | undefined;
}

/** Whose versions are asked for. */
export interface VersionPlace {
	levelId: string;
	/** Of the published level it was opened from, or empty. */
	publishedId: string;
	isSignedIn: boolean;
}

const reasonLabels: Record<VersionReason, string> = {
	named: 'Named',
	session: 'While editing',
	change: 'Before a large change',
	restore: 'Before going back'
};

export async function keepVersion(
	levelId: string,
	level: Level,
	reason: VersionReason,
	name = ''
): Promise<void> {
	const content = await packVersion(level);
	const unpacked = await unpackVersion(content);
	await addLocalVersion({
		id: crypto.randomUUID().replaceAll('-', ''),
		levelId,
		name,
		reason,
		createdAt: Date.now(),
		noteCount: noteCountOf(unpacked),
		contentBytes: content.length,
		fingerprint: await fingerprintOf(unpacked),
		content
	});
}

function formOf({ name, reason, createdAt, content }: LocalVersion): FormData {
	const form = new FormData();
	form.set('content', new Blob([content as BlobPart], { type: 'application/zip' }));
	form.set('name', name);
	form.set('reason', reason);
	form.set('createdAt', String(createdAt));
	return form;
}

let sending: Promise<void> = Promise.resolve();

/**
 * Sends what waits in the browser, oldest first. It waits on while the account does not have the level or takes
 * no more. One call after the other, so that none is sent twice.
 */
export function sendVersions(levelId: string): Promise<void> {
	const sent = sending.then(() => sendWaiting(levelId));
	sending = sent.catch(() => {});
	return sent;
}

async function sendWaiting(levelId: string): Promise<void> {
	const waiting = await listLocalVersions(levelId);
	for (const version of waiting.reverse()) {
		const response = await fetch(versionsPath(levelId), { method: 'POST', body: formOf(version) });
		if (!response.ok) return;
		await removeLocalVersion(version.id);
	}
}

async function levelFrom(address: string): Promise<Level> {
	const response = await fetch(address);
	if (!response.ok) throw new Error(await messageOf(response));
	return readLevel(new Uint8Array(await response.arrayBuffer()));
}

async function deleteAt(address: string): Promise<void> {
	const response = await fetch(address, { method: 'DELETE' });
	if (!response.ok) throw new Error(await messageOf(response));
}

function entryOf(
	summary: VersionSummary,
	load: () => Promise<Level>,
	remove: () => Promise<void>
): VersionEntry {
	const { id, name, reason, createdAt, noteCount } = summary;
	const entry: VersionEntry = {
		key: id,
		label: name || reasonLabels[reason],
		createdAt,
		noteCount,
		load: async () => recordIfGenerated(await load()),
		remove: undefined
	};
	if (reason === 'named') entry.remove = remove;
	return entry;
}

async function browserEntries(levelId: string): Promise<VersionEntry[]> {
	const versions = await listLocalVersions(levelId);
	return versions.map((version) =>
		entryOf(
			version,
			() => unpackVersion(version.content),
			() => removeLocalVersion(version.id)
		)
	);
}

/** Without a connection or a level in the account, there are none. */
async function listedAt<Version>(address: string): Promise<Version[]> {
	try {
		const response = await fetch(address);
		if (response.ok) return ((await response.json()) as { versions: Version[] }).versions;
	} catch (failure) {
		console.warn('Versions could not be loaded', failure);
	}
	return [];
}

async function accountEntries(levelId: string): Promise<VersionEntry[]> {
	const path = versionsPath(levelId);
	const versions = await listedAt<VersionSummary>(path);
	return versions.map((version) =>
		entryOf(
			version,
			() => levelFrom(`${path}/${version.id}`),
			() => deleteAt(`${path}/${version.id}`)
		)
	);
}

export function publishedKey(number: number): string {
	return `published-${number}`;
}

async function publishedEntries(publishedId: string): Promise<VersionEntry[]> {
	if (publishedId === '') return [];
	const path = publishedVersionsPath(publishedId);
	const versions = await listedAt<{ number: number; createdAt: number }>(path);
	return versions.map(({ number, createdAt }) => ({
		key: publishedKey(number),
		label: `Published version ${number}`,
		createdAt,
		noteCount: undefined,
		load: async () => recordIfGenerated(await levelFrom(`${path}/${number}`)),
		remove: undefined
	}));
}

/** Newest first. */
export async function listVersions(place: VersionPlace): Promise<VersionEntry[]> {
	const { levelId, publishedId, isSignedIn } = place;
	// Before the browser is read, or what is sent meanwhile would be listed twice
	if (isSignedIn) {
		await sendVersions(levelId).catch((failure: unknown) => console.warn(failure));
	}
	const lists = [browserEntries(levelId)];
	if (isSignedIn) {
		lists.push(accountEntries(levelId), publishedEntries(publishedId));
	}
	const entries = (await Promise.all(lists)).flat();
	return entries.sort((first, second) => second.createdAt - first.createdAt);
}
