/** Asks the site ahead of an upload whether the song of a level may be published. */
import type { Level } from '#lib/level/index.ts';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import { songOf } from '#lib/preview/levelChoice.ts';

async function hashOf(file: Uint8Array): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', file as Uint8Array<ArrayBuffer>);
	return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Only finds files the site has met before, since it gets the hash and not the song. Everything else, such as
 * another recording of a blocked song or a failed request, is left to the check of the upload.
 */
export async function isKnownAsBlocked(level: Level): Promise<boolean> {
	const song = songOf(level);
	const cleaned = song && withoutSongTags(song);
	if (cleaned === undefined) return false;
	try {
		const response = await fetch(`/api/songs/${await hashOf(cleaned)}`);
		if (!response.ok) return false;
		const { blocked } = (await response.json()) as { blocked: boolean };
		return blocked;
	} catch {
		return false;
	}
}
