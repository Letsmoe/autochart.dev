/** Info.dat: read in versions 2 and 4, written as 2.1.0. For 4 see `writeInfoV4.ts`. */
import { defaultRotatingEnvironment, withListedEnvironments } from './environments';
import { isObject, numberOr, objectList, stringOr, unknownFields, type JsonObject } from './json';
import { isRotating } from './laneRotations';
import type { Color, ColorScheme, Difficulty, LevelInfo } from './model';

export const defaultEnvironment = 'DefaultEnvironment';
/** In the custom data of version 4: details that it has no place for. */
export const olderDetailsKey = '_autoChartOlderDetails';

/** A difficulty as Info.dat lists it, before its files are read. */
export interface DifficultyEntry extends Omit<Difficulty, 'beatmap'> {
	lightshowFileName?: string;
}

export interface ParsedInfo {
	info: LevelInfo;
	entries: DifficultyEntry[];
	audioDataFileName?: string;
}

export const colorNames = [
	'saberAColor',
	'saberBColor',
	'environmentColor0',
	'environmentColor1',
	'environmentColorW',
	'obstaclesColor',
	'environmentColor0Boost',
	'environmentColor1Boost',
	'environmentColorWBoost'
] as const;

function readColor(value: unknown): Color | undefined {
	if (typeof value === 'string') {
		return readHexColor(value);
	}
	if (!isObject(value)) {
		return undefined;
	}
	return {
		r: numberOr(value.r, 0),
		g: numberOr(value.g, 0),
		b: numberOr(value.b, 0),
		a: numberOr(value.a, 1)
	};
}

function readHexColor(text: string): Color | undefined {
	const match = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(text);
	if (match === null) {
		return undefined;
	}
	const [red, green, blue] = [0, 2, 4].map(
		(start) => parseInt(match[1].slice(start, start + 2), 16) / 255
	);
	let alpha = 1;
	if (match[2] !== undefined) {
		alpha = parseInt(match[2], 16) / 255;
	}
	return { r: red, g: green, b: blue, a: alpha };
}

function readColorScheme(source: JsonObject, nameKey: string): ColorScheme {
	const scheme: ColorScheme = {
		useOverride: Boolean(source.useOverride),
		name: stringOr(source[nameKey], '')
	};
	for (const colorName of colorNames) {
		const color = readColor(source[colorName]);
		if (color !== undefined) {
			scheme[colorName] = color;
		}
	}
	return scheme;
}

function readSchemeV2(entry: JsonObject): ColorScheme {
	let colors: JsonObject = {};
	if (isObject(entry.colorScheme)) {
		colors = entry.colorScheme;
	}
	const scheme = readColorScheme(colors, 'colorSchemeId');
	scheme.useOverride = Boolean(entry.useOverride);
	return scheme;
}

function readSchemeV4(entry: JsonObject): ColorScheme {
	const scheme = readColorScheme(entry, 'colorSchemeName');
	scheme.useOverride = Boolean(entry.overrideNotes) || Boolean(entry.overrideLights);
	return scheme;
}

function stringList(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter((entry) => typeof entry === 'string');
}

const v2InfoKeys = [
	'_version',
	'_songName',
	'_songSubName',
	'_songAuthorName',
	'_levelAuthorName',
	'_beatsPerMinute',
	'_shuffle',
	'_shufflePeriod',
	'_previewStartTime',
	'_previewDuration',
	'_songFilename',
	'_coverImageFilename',
	'_environmentName',
	'_allDirectionsEnvironmentName',
	'_environmentNames',
	'_colorSchemes',
	'_songTimeOffset',
	'_difficultyBeatmapSets'
];

const v2DifficultyKeys = [
	'_difficulty',
	'_difficultyRank',
	'_beatmapFilename',
	'_noteJumpMovementSpeed',
	'_noteJumpStartBeatOffset',
	'_beatmapColorSchemeIdx',
	'_environmentNameIdx'
];

function readEntryV2(source: JsonObject, characteristic: string): DifficultyEntry {
	return {
		characteristic,
		name: stringOr(source._difficulty, 'Expert'),
		fileName: stringOr(source._beatmapFilename, ''),
		noteJumpSpeed: numberOr(source._noteJumpMovementSpeed, 0),
		noteJumpOffset: numberOr(source._noteJumpStartBeatOffset, 0),
		colorSchemeIndex: numberOr(source._beatmapColorSchemeIdx, 0),
		environmentIndex: numberOr(source._environmentNameIdx, 0),
		unknown: unknownFields(source, v2DifficultyKeys)
	};
}

export function readInfoV2(file: JsonObject): ParsedInfo {
	const environmentName = stringOr(file._environmentName, defaultEnvironment);
	const sets = objectList(file._difficultyBeatmapSets, '_difficultyBeatmapSets');
	const entries = sets.flatMap((set) =>
		objectList(set._difficultyBeatmaps, '_difficultyBeatmaps').map((entry) =>
			readEntryV2(entry, stringOr(set._beatmapCharacteristicName, 'Standard'))
		)
	);
	const info: LevelInfo = {
		songName: stringOr(file._songName, ''),
		songSubName: stringOr(file._songSubName, ''),
		songAuthorName: stringOr(file._songAuthorName, ''),
		levelAuthorName: stringOr(file._levelAuthorName, ''),
		beatsPerMinute: numberOr(file._beatsPerMinute, 120),
		previewStartTime: numberOr(file._previewStartTime, 12),
		previewDuration: numberOr(file._previewDuration, 10),
		songFileName: stringOr(file._songFilename, 'song.egg'),
		coverFileName: stringOr(file._coverImageFilename, 'cover.png'),
		environmentName,
		allDirectionsEnvironmentName: stringOr(
			file._allDirectionsEnvironmentName,
			defaultRotatingEnvironment
		),
		environmentNames: stringList(file._environmentNames),
		colorSchemes: objectList(file._colorSchemes, '_colorSchemes').map(readSchemeV2),
		songTimeOffset: numberOr(file._songTimeOffset, 0),
		shuffle: numberOr(file._shuffle, 0),
		shufflePeriod: numberOr(file._shufflePeriod, 0.5),
		unknown: unknownFields(file, v2InfoKeys)
	};
	return withListedEnvironments(info, entries);
}

function readEntryV4(source: JsonObject): DifficultyEntry {
	const unknown = unknownFields(source, [
		'characteristic',
		'difficulty',
		'environmentNameIdx',
		'beatmapColorSchemeIdx',
		'noteJumpMovementSpeed',
		'noteJumpStartBeatOffset',
		'beatmapDataFilename',
		'lightshowDataFilename',
		'customData'
	]);
	if (isObject(source.customData) && Object.keys(source.customData).length > 0) {
		unknown._customData = source.customData;
	}
	return {
		characteristic: stringOr(source.characteristic, 'Standard'),
		name: stringOr(source.difficulty, 'Expert'),
		fileName: stringOr(source.beatmapDataFilename, ''),
		lightshowFileName: stringOr(source.lightshowDataFilename, ''),
		noteJumpSpeed: numberOr(source.noteJumpMovementSpeed, 0),
		noteJumpOffset: numberOr(source.noteJumpStartBeatOffset, 0),
		colorSchemeIndex: numberOr(source.beatmapColorSchemeIdx, 0),
		environmentIndex: numberOr(source.environmentNameIdx, 0),
		unknown
	};
}

function objectOrEmpty(value: unknown): JsonObject {
	if (!isObject(value)) {
		return {};
	}
	return value;
}

export function mapperNames(entries: JsonObject[]): string {
	const names = entries.flatMap((entry) => {
		const authors = objectOrEmpty(entry.beatmapAuthors);
		return [...stringList(authors.mappers), ...stringList(authors.lighters)];
	});
	return [...new Set(names)].join(', ');
}

/** Custom data keeps the name it has in version 2, and gives back what this site wrote for lack of a place. */
function customDetails({
	customData
}: JsonObject): Partial<LevelInfo> & Pick<LevelInfo, 'unknown'> {
	if (!isObject(customData)) {
		return { unknown: {} };
	}
	const { [olderDetailsKey]: older, ...rest } = customData;
	const unknown: JsonObject = {};
	if (Object.keys(rest).length > 0) {
		unknown._customData = rest;
	}
	if (!isObject(older)) {
		return { unknown };
	}
	return {
		...(typeof older.environmentName === 'string' && { environmentName: older.environmentName }),
		allDirectionsEnvironmentName: stringOr(
			older.allDirectionsEnvironmentName,
			defaultRotatingEnvironment
		),
		songTimeOffset: numberOr(older.songTimeOffset, 0),
		shuffle: numberOr(older.shuffle, 0),
		shufflePeriod: numberOr(older.shufflePeriod, 0.5),
		unknown
	};
}

/** Version 4 only lists stages and has none for all levels that turn the player. */
function rotatingEnvironmentIn(entries: DifficultyEntry[], environmentNames: string[]): string {
	const rotating = entries.find(isRotating);
	if (rotating === undefined) {
		return defaultRotatingEnvironment;
	}
	return environmentNames[rotating.environmentIndex] || defaultRotatingEnvironment;
}

export function readInfoV4(file: JsonObject): ParsedInfo {
	const song = objectOrEmpty(file.song);
	const audio = objectOrEmpty(file.audio);
	const beatmaps = objectList(file.difficultyBeatmaps, 'difficultyBeatmaps');
	const environmentNames = stringList(file.environmentNames);
	const entries = beatmaps.map(readEntryV4);
	const info: LevelInfo = {
		songName: stringOr(song.title, ''),
		songSubName: stringOr(song.subTitle, ''),
		songAuthorName: stringOr(song.author, ''),
		levelAuthorName: mapperNames(beatmaps),
		beatsPerMinute: numberOr(audio.bpm, 120),
		previewStartTime: numberOr(audio.previewStartTime, 12),
		previewDuration: numberOr(audio.previewDuration, 10),
		songFileName: stringOr(audio.songFilename, 'song.egg'),
		coverFileName: stringOr(file.coverImageFilename, 'cover.png'),
		environmentName: stringOr(environmentNames[0], defaultEnvironment),
		allDirectionsEnvironmentName: rotatingEnvironmentIn(entries, environmentNames),
		environmentNames,
		colorSchemes: objectList(file.colorSchemes, 'colorSchemes').map(readSchemeV4),
		songTimeOffset: 0,
		shuffle: 0,
		shufflePeriod: 0.5,
		...customDetails(file)
	};
	return {
		info,
		entries,
		audioDataFileName: stringOr(audio.audioDataFilename, '')
	};
}

const difficultyRanks: Record<string, number> = {
	Easy: 1,
	Normal: 3,
	Hard: 5,
	Expert: 7,
	ExpertPlus: 9
};

function writeColorScheme(scheme: ColorScheme): JsonObject {
	const colors: JsonObject = { colorSchemeId: scheme.name };
	for (const colorName of colorNames) {
		if (scheme[colorName] !== undefined) {
			colors[colorName] = scheme[colorName];
		}
	}
	return { useOverride: scheme.useOverride, colorScheme: colors };
}

function writeEntry(difficulty: Omit<Difficulty, 'beatmap'>): JsonObject {
	return {
		...difficulty.unknown,
		_difficulty: difficulty.name,
		_difficultyRank: difficultyRanks[difficulty.name],
		_beatmapFilename: difficulty.fileName,
		_noteJumpMovementSpeed: difficulty.noteJumpSpeed,
		_noteJumpStartBeatOffset: difficulty.noteJumpOffset,
		_beatmapColorSchemeIdx: difficulty.colorSchemeIndex,
		_environmentNameIdx: difficulty.environmentIndex
	};
}

export function writeInfo(
	info: LevelInfo,
	difficulties: Omit<Difficulty, 'beatmap'>[]
): JsonObject {
	const characteristics = [...new Set(difficulties.map((difficulty) => difficulty.characteristic))];
	let environmentNames = info.environmentNames;
	if (environmentNames.length === 0) {
		environmentNames = [info.environmentName];
	}
	return {
		...info.unknown,
		_version: '2.1.0',
		_songName: info.songName,
		_songSubName: info.songSubName,
		_songAuthorName: info.songAuthorName,
		_levelAuthorName: info.levelAuthorName,
		_beatsPerMinute: info.beatsPerMinute,
		_shuffle: info.shuffle,
		_shufflePeriod: info.shufflePeriod,
		_previewStartTime: info.previewStartTime,
		_previewDuration: info.previewDuration,
		_songFilename: info.songFileName,
		_coverImageFilename: info.coverFileName,
		_environmentName: info.environmentName,
		_allDirectionsEnvironmentName: info.allDirectionsEnvironmentName,
		_environmentNames: environmentNames,
		_colorSchemes: info.colorSchemes.map(writeColorScheme),
		_songTimeOffset: info.songTimeOffset,
		_difficultyBeatmapSets: characteristics.map((characteristic) => ({
			_beatmapCharacteristicName: characteristic,
			_difficultyBeatmaps: difficulties
				.filter((difficulty) => difficulty.characteristic === characteristic)
				.sort((first, second) => difficultyRanks[first.name] - difficultyRanks[second.name])
				.map(writeEntry)
		}))
	};
}
