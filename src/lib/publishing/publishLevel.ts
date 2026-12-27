/** Sends a level to the site, with its song and its cover. */
import { writeLevel, type Level } from '#lib/level/index.ts';
import { blockedSongStatus } from '#lib/shared/blockedSongs.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';

export type PublishOutcome =
	| { kind: 'published'; id: string }
	| { kind: 'refused'; message: string }
	/** Nobody may publish the song; the level itself is fine. */
	| { kind: 'songBlocked' };

async function refusal(response: Response): Promise<PublishOutcome> {
	if (response.status === blockedSongStatus) return { kind: 'songBlocked' };
	try {
		const { message } = (await response.json()) as { message?: string };
		if (message) return { kind: 'refused', message };
	} catch {
		// An answer from something in between, such as a proxy, holds no message
	}
	return { kind: 'refused', message: `The site answered with an error (${response.status}).` };
}

/**
 * Adds the level to a form that holds its details. `replacedId` is the level that gets a new version; empty
 * for a new level.
 */
export async function publishLevel(
	level: Level,
	details: FormData,
	replacedId: string
): Promise<PublishOutcome> {
	const archive = await writeLevel(level);
	if (archive.length > levelLimits.archiveBytes) {
		return { kind: 'refused', message: 'The level is larger than 40 MB. Use a smaller song file.' };
	}
	details.set('archive', new Blob([archive as BlobPart], { type: 'application/zip' }), 'level.zip');
	let [address, method] = ['/api/levels', 'POST'];
	if (replacedId) {
		[address, method] = [`/api/levels/${encodeURIComponent(replacedId)}`, 'PUT'];
	}
	const response = await fetch(address, { method, body: details });
	if (!response.ok) return refusal(response);
	const { id } = (await response.json()) as { id: string };
	return { kind: 'published', id };
}
