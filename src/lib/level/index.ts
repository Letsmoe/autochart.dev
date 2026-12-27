/** Beat Saber levels as zip archives. Runs in the browser and on the server. */
import { writtenShows } from '#lib/elements/showFiles.ts';
import { LevelError } from './errors';
import { writeInfo } from './info';
import type { JsonObject } from './json';
import type { Difficulty, Level } from './model';
import { withoutSongTags } from './oggTags';
import { withoutLocalPaths } from './personal';
import { withoutPictureTags } from './pictureTags';
import { levelFromFiles, type ReadOptions } from './read';
import { writeV3 } from './writeV3';
import { unzip, zip } from './zip';

export * from './authorship';
export { LevelError } from './errors';
export type { ReadOptions } from './read';
export * from './model';
export { summarizeLevel, songDurationSeconds } from './summary';
export type { DifficultySummary, LevelSummary } from './summary';
export { TempoMap } from './timing';

/** Throws LevelError. */
export function readLevel(archive: Uint8Array, options: ReadOptions = {}): Promise<Level> {
	try {
		return Promise.resolve(levelFromFiles(unzip(archive), options));
	} catch (failure) {
		return Promise.reject(failure as Error);
	}
}

function jsonBytes(content: JsonObject): Uint8Array {
	return new TextEncoder().encode(JSON.stringify(content));
}

/** The files are named after what they are: the names they came with can be personal. */
function withFileNames(level: Level): Difficulty[] {
	return level.difficulties.map((difficulty) => ({
		...difficulty,
		fileName: `${difficulty.name}${difficulty.characteristic.replaceAll(/[^\w]/g, '')}.dat`
	}));
}

function writtenSong(level: Level, files: Map<string, Uint8Array>): string {
	const song = level.files.get(level.info.songFileName);
	if (song === undefined) {
		return 'song.egg';
	}
	const cleaned = withoutSongTags(song);
	if (cleaned === undefined) {
		throw new LevelError('The song of a level must be an Ogg Vorbis file.');
	}
	files.set('song.egg', cleaned);
	return 'song.egg';
}

function writtenCover(level: Level, files: Map<string, Uint8Array>): string {
	const cover = level.files.get(level.info.coverFileName);
	if (cover === undefined) {
		return 'cover.png';
	}
	const picture = withoutPictureTags(cover);
	if (picture === undefined) {
		throw new LevelError('The cover of a level must be a JPEG or PNG picture.');
	}
	const name = `cover.${picture.extension}`;
	files.set(name, picture.bytes);
	return name;
}

/** Holds the charts, the song and the cover, without what could tell something about their maker's PC. */
export function writeLevel(level: Level): Promise<Uint8Array> {
	try {
		const files = new Map<string, Uint8Array>();
		const info = {
			...level.info,
			songFileName: writtenSong(level, files),
			coverFileName: writtenCover(level, files)
		};
		const difficulties = withFileNames(level);
		files.set('Info.dat', jsonBytes(withoutLocalPaths(writeInfo(info, difficulties))));
		for (const difficulty of difficulties) {
			files.set(difficulty.fileName, jsonBytes(withoutLocalPaths(writeV3(difficulty.beatmap))));
		}
		for (const [name, content] of writtenShows(difficulties)) {
			files.set(name, new TextEncoder().encode(content));
		}
		return Promise.resolve(zip(files));
	} catch (failure) {
		return Promise.reject(failure as Error);
	}
}
