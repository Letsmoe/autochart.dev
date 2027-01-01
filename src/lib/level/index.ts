/** Beat Saber levels as zip archives. Runs in the browser and on the server. */
import { writtenShows } from '#lib/elements/showFiles.ts';
import { writeAudioData } from './audioData';
import { LevelError } from './errors';
import { writeInfo } from './info';
import type { JsonObject } from './json';
import { withEncodedPlaces, withRequirements } from './mappingExtensions';
import type { Difficulty, Level, LevelInfo } from './model';
import { withoutSongTags } from './oggTags';
import { withoutLocalPaths } from './personal';
import { withoutPictureTags } from './pictureTags';
import { levelFromFiles, type ReadOptions } from './read';
import { audioDataFileName, lightsFileName, writeInfoV4 } from './writeInfoV4';
import { writeV3 } from './writeV3';
import { writeLightsV4, writeV4 } from './writeV4';
import { unzip, zip } from './zip';

export * from './authorship';
export * from './environments';
export { LevelError } from './errors';
export * from './laneRotations';
export type { ReadOptions } from './read';
export { withAllLists } from './earlierDifficulty';
export * from './mappingExtensions';
export * from './model';
export * from './objectColors';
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

/**
 * The difficulties as the files have them. They are named after what they are: the names they came with can be
 * personal.
 */
function withFileNames(level: Level): Difficulty[] {
	return level.difficulties.map((difficulty) => ({
		...withRequirements(difficulty),
		beatmap: withEncodedPlaces(difficulty.beatmap),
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

function chartsV3(info: LevelInfo, difficulties: Difficulty[]): [string, JsonObject][] {
	return [
		['Info.dat', writeInfo(info, difficulties)],
		...difficulties.map(({ fileName, beatmap }): [string, JsonObject] => [
			fileName,
			writeV3(beatmap)
		])
	];
}

function chartsV4(level: Level, difficulties: Difficulty[]): [string, JsonObject][] {
	return [
		['Info.dat', writeInfoV4(level, difficulties)],
		[audioDataFileName, writeAudioData(level)],
		...difficulties.flatMap(({ fileName, beatmap }): [string, JsonObject][] => [
			[fileName, writeV4(beatmap)],
			[lightsFileName(fileName), writeLightsV4(beatmap)]
		])
	];
}

/** In version 4, all difficulties follow the tempo of the song. */
export function sharesTempo({ difficulties }: Level): boolean {
	const tempos = difficulties.map(({ beatmap }) =>
		JSON.stringify(beatmap.bpmEvents.map(({ beat, beatsPerMinute }) => [beat, beatsPerMinute]))
	);
	return new Set(tempos).size <= 1;
}

/** Older versions of the game and of its mods do not know version 4, so it is only for what needs it. */
function needsV4(level: Level): boolean {
	const hasSpeeds = level.difficulties.some(({ beatmap }) => beatmap.jumpSpeedEvents.length > 0);
	return hasSpeeds && sharesTempo(level);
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
		let charts = chartsV3(info, difficulties);
		if (needsV4(level)) {
			charts = chartsV4({ ...level, info, files }, difficulties);
		}
		for (const [name, content] of charts) {
			files.set(name, jsonBytes(withoutLocalPaths(content)));
		}
		for (const [name, content] of writtenShows(difficulties)) {
			files.set(name, new TextEncoder().encode(content));
		}
		return Promise.resolve(zip(files));
	} catch (failure) {
		return Promise.reject(failure as Error);
	}
}
