/**
 * A version of a level as it is stored: its charts and details as a zip, without the song and the cover, which
 * a version takes from the level it belongs to.
 */
import { readLevel, writeLevel, type Level } from '#lib/level/index.ts';
import { stableText } from './stableText';

export function withoutMedia(level: Level): Level {
	return { ...level, files: new Map() };
}

export function packVersion(level: Level): Promise<Uint8Array> {
	return writeLevel(withoutMedia(level));
}

export function unpackVersion(content: Uint8Array): Promise<Level> {
	return readLevel(content);
}

/** Equal for two versions that hold the same. */
export async function fingerprintOf({ info, difficulties }: Level): Promise<string> {
	const text = new TextEncoder().encode(stableText({ info, difficulties }));
	const digest = await crypto.subtle.digest('SHA-256', text);
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function noteCountOf({ difficulties }: Level): number {
	return difficulties.reduce((total, { beatmap }) => total + beatmap.notes.length, 0);
}
