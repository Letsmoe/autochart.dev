/** A level from the files of its archive. */
import { withCheckedSaber } from '#lib/elements/levelData.ts';
import { showFileName, withShows } from '#lib/elements/showFiles.ts';
import { LevelError } from './errors';
import { readInfoV2, readInfoV4, type DifficultyEntry, type ParsedInfo } from './info';
import { numberOr, objectList, parseJson, stringOr, type JsonObject } from './json';
import { difficultyNames, type Beatmap, type BpmEvent, type Difficulty, type Level } from './model';
import { readV2 } from './readV2';
import { readV3 } from './readV3';
import { readV4 } from './readV4';
import { isOggVorbis } from './oggTags';
import { withoutPictureTags } from './pictureTags';

const maxJsonBytes = 30 * 1024 * 1024;
const maxDifficulties = 25;

/** Files are looked up without regard to case, as on Windows, where most levels are made. */
class Folder {
	private names: Map<string, string>;

	constructor(private files: Map<string, Uint8Array>) {
		this.names = new Map([...files.keys()].map((name) => [name.toLowerCase(), name]));
	}

	nameOf(name: string): string | undefined {
		return this.names.get(name.toLowerCase());
	}

	sizeOf(name: string): number {
		return this.content(name).length;
	}

	json(name: string, mostBytes = maxJsonBytes): JsonObject {
		const content = this.content(name);
		if (content.length > mostBytes) {
			throw new LevelError(`${name} is too large.`);
		}
		return parseJson(content, name);
	}

	private content(name: string): Uint8Array {
		const found = this.nameOf(name);
		if (found === undefined) {
			throw new LevelError(`The level is missing the file ${name || '(without a name)'}.`);
		}
		return this.files.get(found) as Uint8Array;
	}
}

function parseInfo(file: JsonObject): ParsedInfo {
	if (stringOr(file.version, '').startsWith('4')) {
		return readInfoV4(file);
	}
	return readInfoV2(file);
}

function readBeatmap(folder: Folder, entry: DifficultyEntry): Beatmap {
	const file = folder.json(entry.fileName);
	const version = stringOr(file.version, stringOr(file._version, ''));
	if (version.startsWith('4')) {
		let lightshow: JsonObject = {};
		if (entry.lightshowFileName) {
			lightshow = folder.json(entry.lightshowFileName);
		}
		return readV4(file, lightshow);
	}
	if (version.startsWith('3')) {
		return readV3(file);
	}
	return readV2(file);
}

/** Version 4 keeps the tempo changes of the song in a file of their own, as spans of samples and beats. */
function tempoOfAudioData(file: JsonObject): BpmEvent[] {
	const frequency = numberOr(file.songFrequency, 44_100);
	const regions = objectList(file.bpmData, 'bpmData');
	const events = regions.map((region) => {
		const seconds = (numberOr(region.ei, 0) - numberOr(region.si, 0)) / frequency;
		const beats = numberOr(region.eb, 0) - numberOr(region.sb, 0);
		return { beat: numberOr(region.sb, 0), beatsPerMinute: (beats / seconds) * 60 };
	});
	return events.filter((event) => Number.isFinite(event.beatsPerMinute));
}

function addSongTempo(folder: Folder, parsed: ParsedInfo, difficulties: Difficulty[]): void {
	if (!parsed.audioDataFileName || folder.nameOf(parsed.audioDataFileName) === undefined) {
		return;
	}
	const events = tempoOfAudioData(folder.json(parsed.audioDataFileName));
	const isSteady =
		events.length === 1 && Math.abs(events[0].beatsPerMinute - parsed.info.beatsPerMinute) < 0.01;
	if (isSteady) {
		return;
	}
	for (const difficulty of difficulties) {
		difficulty.beatmap.bpmEvents = events.map((event) => ({ ...event }));
	}
}

function readDifficulty(folder: Folder, entry: DifficultyEntry): Difficulty {
	const difficulty = { ...entry };
	delete difficulty.lightshowFileName;
	return { ...difficulty, beatmap: readBeatmap(folder, entry) };
}

/** The files Info.dat names that hold charts. */
function chartFiles(folder: Folder, parsed: ParsedInfo): Set<string | undefined> {
	const names = parsed.entries.flatMap((entry) => [entry.fileName, entry.lightshowFileName]);
	names.push('Info.dat', parsed.audioDataFileName);
	return new Set(names.filter((name) => name !== undefined).map((name) => folder.nameOf(name)));
}

function addSong(
	folder: Folder,
	files: Map<string, Uint8Array>,
	level: Pick<Level, 'info' | 'files'>
) {
	const name = folder.nameOf(level.info.songFileName);
	if (name === undefined) {
		return;
	}
	const song = files.get(name) as Uint8Array;
	if (!isOggVorbis(song)) {
		throw new LevelError('The song of the level must be an Ogg Vorbis file.');
	}
	level.files.set(name, song);
	level.info.songFileName = name;
}

function addCover(
	folder: Folder,
	files: Map<string, Uint8Array>,
	level: Pick<Level, 'info' | 'files'>
) {
	const name = folder.nameOf(level.info.coverFileName);
	if (name === undefined) {
		return;
	}
	const cover = files.get(name) as Uint8Array;
	if (withoutPictureTags(cover) === undefined) {
		throw new LevelError('The cover of the level must be a JPEG or PNG picture.');
	}
	level.files.set(name, cover);
	level.info.coverFileName = name;
}

/** The song and the cover, which are all a level can hold besides its charts. Published ones have neither. */
function mediaFiles(folder: Folder, files: Map<string, Uint8Array>, parsed: ParsedInfo) {
	const media = new Map<string, Uint8Array>();
	addSong(folder, files, { info: parsed.info, files: media });
	addCover(folder, files, { info: parsed.info, files: media });
	return media;
}

function refuseOtherFiles(folder: Folder, files: Map<string, Uint8Array>, known: Set<unknown>) {
	const other = [...files.keys()].find((name) => !known.has(name));
	if (other !== undefined) {
		throw new LevelError(
			`A level holds only its charts, song and cover, but this zip also holds ${other}.`
		);
	}
}

export interface ReadOptions {
	/** Leaves out files a level does not hold instead of refusing the level. */
	dropOtherFiles?: boolean;
}

/**
 * Throws LevelError. Difficulties of unknown names are left out. The song and cover names in the info are
 * spelled as the files are.
 */
export function levelFromFiles(files: Map<string, Uint8Array>, options: ReadOptions): Level {
	const folder = new Folder(files);
	if (folder.nameOf('Info.dat') === undefined) {
		throw new LevelError('This zip holds no level: there is no Info.dat in it.');
	}
	const parsed = parseInfo(folder.json('Info.dat'));
	if (parsed.entries.length > maxDifficulties) {
		throw new LevelError('The level has too many difficulties.');
	}
	const entries = withShows(parsed.entries, folder).filter((entry) =>
		difficultyNames.includes(entry.name)
	);
	if (entries.length === 0) {
		throw new LevelError('The level has no difficulty.');
	}
	const difficulties = entries.map((entry) => readDifficulty(folder, entry));
	addSongTempo(folder, parsed, difficulties);
	const media = mediaFiles(folder, files, parsed);
	const charts = chartFiles(folder, parsed);
	// Also the charts that are not read have to be what they are named as.
	for (const name of charts) {
		if (name !== undefined) {
			folder.json(name);
		}
	}
	if (!options.dropOtherFiles) {
		const shows = parsed.entries.map(({ fileName }) => folder.nameOf(showFileName(fileName)));
		refuseOtherFiles(folder, files, new Set([...charts, ...shows, ...media.keys()]));
	}
	return { info: withCheckedSaber(parsed.info), difficulties, files: media };
}
