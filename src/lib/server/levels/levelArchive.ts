/** Turns an uploaded zip, which is untrusted, into what gets stored. A refused upload throws `RequestError`. */
import {
	chartsOf,
	isAiGenerated,
	LevelError,
	readLevel,
	summarizeLevel,
	writeLevel
} from '#lib/level/index.ts';
import type { GeneratedObject, Level, LevelSummary } from '#lib/level/index.ts';
import { withMapperName } from '#lib/level/mapperName.ts';
import { withoutSongTags } from '#lib/level/oggTags.ts';
import { unzip } from '#lib/level/zip.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { listenTo, thumbnailOf } from '#lib/server/songs/mediaTools.ts';
import { ToolFailure } from '#lib/server/songs/runTool.ts';
import type { NewSong } from '#lib/server/songs/songLibrary.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import { usesOf, type LevelUses } from './levelUses';

export interface LevelArchive {
	summary: LevelSummary;
	aiGenerated: boolean;
	/** The notes, bombs and walls of each difficulty. */
	charts: GeneratedObject[][];
	uses: LevelUses;
	/** Written anew from what was read, so nothing hidden in the upload is kept. */
	archive: Uint8Array;
	song: NewSong;
	/** A small JPEG, if the level has a cover. */
	thumbnail: Uint8Array | undefined;
}

const zipLimits = {
	archiveBytes: levelLimits.archiveBytes,
	entries: levelLimits.files,
	entryBytes: levelLimits.unpackedBytes,
	totalBytes: levelLimits.unpackedBytes
};

function refuse(message: string): never {
	throw new RequestError(422, message);
}

function songFileOf(level: Level): Uint8Array {
	const song = level.files.get(level.info.songFileName);
	if (!song) refuse('The level comes without its song.');
	const cleaned = withoutSongTags(song);
	if (!cleaned) refuse('The song of a level must be an Ogg Vorbis file.');
	return cleaned;
}

/** Too short a song could not be told from others, and the end of a long one would go unchecked. */
function assertLength(seconds: number) {
	if (seconds < levelLimits.shortestSongSeconds) {
		refuse(`The song has to be at least ${levelLimits.shortestSongSeconds} seconds long.`);
	}
	if (seconds > levelLimits.songSeconds) refuse('The song may be up to 60 minutes long.');
}

type SongNames = Pick<LevelSummary, 'songName' | 'songAuthorName'>;

async function inspectSong(file: Uint8Array, names: SongNames): Promise<NewSong> {
	const sound = await listenTo(file);
	assertLength(sound.durationSeconds);
	const { songName: name, songAuthorName: artist } = names;
	return { hash: hashContent(file), name, artist, ...sound };
}

async function inspectLevel(upload: Uint8Array, ownerName: string): Promise<LevelArchive> {
	// The reader has wider limits of its own; these are checked first
	unzip(upload, zipLimits);
	const level = withMapperName(await readLevel(upload), ownerName);
	const songFile = songFileOf(level);
	const summary = summarizeLevel(level);
	assertLength(summary.durationSeconds);
	const cover = level.files.get(level.info.coverFileName);
	return {
		summary,
		aiGenerated: isAiGenerated(level),
		charts: chartsOf(level),
		uses: usesOf(level),
		archive: await writeLevel(level),
		song: await inspectSong(songFile, summary),
		thumbnail: cover && (await thumbnailOf(cover))
	};
}

/** A stored level without its song and its cover. */
export async function chartsOnly(archive: Uint8Array): Promise<Uint8Array> {
	const level = await readLevel(archive);
	return writeLevel({ ...level, files: new Map() });
}

/** For a song that others get to hear before its level is published. */
export async function inspectSongFile(file: Uint8Array, names: SongNames): Promise<NewSong> {
	try {
		return await inspectSong(file, names);
	} catch (error) {
		if (error instanceof ToolFailure) refuse('The song of the level is broken.');
		throw error;
	}
}

/** The owner becomes the mapper of a level that names only the generator. */
export async function inspectArchive(upload: Uint8Array, ownerName: string): Promise<LevelArchive> {
	try {
		return await inspectLevel(upload, ownerName);
	} catch (error) {
		if (error instanceof LevelError) refuse(error.message);
		if (error instanceof ToolFailure) refuse('The song or the cover of the level is broken.');
		throw error;
	}
}
