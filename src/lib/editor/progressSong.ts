/** The song of a level in progress on its way to the account and back. */
import type { Level } from '#lib/level/index.ts';
import { songOf } from '#lib/preview/levelChoice.ts';
import { blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import { progressLimits, progressPath } from '#lib/shared/levelsInProgress.ts';

/** `refused` is not tried again: the account does not take this song. */
export type SongState = 'missing' | 'kept' | 'refused';

const tooManyRequests = 429;

function addressOf(id: string): string {
	return `${progressPath}/${encodeURIComponent(id)}/song`;
}

/** What the site says about a failed request. */
export async function messageOf(response: Response): Promise<string> {
	try {
		const { message } = (await response.json()) as { message?: string };
		if (message) return message;
	} catch {
		// An answer from something in between, such as a proxy, holds no message
	}
	return `The site answered with an error (${response.status}).`;
}

function isForLater(status: number): boolean {
	return status === tooManyRequests || status === 401 || status === 403 || status === 404;
}

/** `message` tells why the account does not take the song. */
export async function sendSong(
	id: string,
	level: Level
): Promise<{ state: SongState; message: string }> {
	const song = songOf(level);
	if (song === undefined) return { state: 'missing', message: '' };
	if (song.length > progressLimits.songBytes) {
		const limit = progressLimits.songBytes / 1_000_000;
		return { state: 'refused', message: `Songs of up to ${limit} MB are kept in your account.` };
	}
	const response = await fetch(addressOf(id), {
		method: 'PUT',
		headers: { 'Content-Type': 'audio/ogg' },
		body: new Blob([song as BlobPart])
	});
	if (response.ok) return { state: 'kept', message: '' };
	if (response.status >= 500 && response.status !== 507) throw new Error(await messageOf(response));
	if (isForLater(response.status)) return { state: 'missing', message: '' };
	return { state: 'refused', message: await messageOf(response) };
}

/** The song from the account, or nothing if it is not there or was blocked since. */
export async function loadSong(id: string): Promise<Uint8Array | undefined> {
	const response = await fetch(addressOf(id));
	if (response.ok) return new Uint8Array(await response.arrayBuffer());
	if (response.status === 404 || response.status === blockedSongStatus) return undefined;
	throw new Error(await messageOf(response));
}
