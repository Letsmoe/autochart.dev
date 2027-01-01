/** Info.dat in version 4.0.1, for levels whose difficulties are written in version 4. */
import { colorNames, mapperNames, olderDetailsKey } from './info';
import type { JsonObject } from './json';
import { customDataV4 } from './mappingExtensions';
import type { Color, ColorScheme, Difficulty, Level, LevelInfo } from './model';
import { songDurationSeconds } from './summary';

export const audioDataFileName = 'AudioData.dat';
const olderDetails = [
	'environmentName',
	'allDirectionsEnvironmentName',
	'songTimeOffset',
	'shuffle',
	'shufflePeriod'
] as const;

export function lightsFileName(fileName: string): string {
	return fileName.replace(/\.dat$/i, '.lights.dat');
}

function hexColor({ r, g, b, a }: Color): string {
	const parts = [r, g, b, a].map((part) => {
		const byte = Math.round(Math.min(1, Math.max(0, part)) * 255);
		return byte.toString(16).padStart(2, '0');
	});
	return parts.join('').toUpperCase();
}

function schemeJson(scheme: ColorScheme): JsonObject {
	const colors: JsonObject = {
		colorSchemeName: scheme.name,
		overrideNotes: scheme.useOverride,
		overrideLights: scheme.useOverride
	};
	for (const colorName of colorNames) {
		const color = scheme[colorName];
		if (color !== undefined) {
			colors[colorName] = hexColor(color);
		}
	}
	return colors;
}

function customDataOf({ unknown }: LevelInfo | Difficulty): JsonObject {
	return (unknown._customData as JsonObject | undefined) || {};
}

function stagesOf({ environmentName, environmentNames }: LevelInfo): string[] {
	if (environmentNames.length === 0) {
		return [environmentName];
	}
	return environmentNames;
}

export function writeInfoV4(level: Level, difficulties: Difficulty[]): JsonObject {
	const { info } = level;
	// Who made which difficulty is known for levels that came in version 4
	const keepsAuthors =
		mapperNames(difficulties.map(({ unknown }) => unknown)) === info.levelAuthorName;
	const ownAuthors = { mappers: [info.levelAuthorName], lighters: [] };
	return {
		version: '4.0.1',
		song: { title: info.songName, subTitle: info.songSubName, author: info.songAuthorName },
		audio: {
			songFilename: info.songFileName,
			songDuration: songDurationSeconds(level),
			audioDataFilename: audioDataFileName,
			bpm: info.beatsPerMinute,
			lufs: 0,
			previewStartTime: info.previewStartTime,
			previewDuration: info.previewDuration
		},
		songPreviewFilename: info.songFileName,
		coverImageFilename: info.coverFileName,
		environmentNames: stagesOf(info),
		colorSchemes: info.colorSchemes.map(schemeJson),
		difficultyBeatmaps: difficulties.map((difficulty) => {
			const { beatmapAuthors, ...unknown } = difficulty.unknown;
			delete unknown._customData;
			return {
				...unknown,
				characteristic: difficulty.characteristic,
				difficulty: difficulty.name,
				beatmapAuthors: (keepsAuthors && beatmapAuthors) || ownAuthors,
				environmentNameIdx: difficulty.environmentIndex,
				beatmapColorSchemeIdx: difficulty.colorSchemeIndex,
				noteJumpMovementSpeed: difficulty.noteJumpSpeed,
				noteJumpStartBeatOffset: difficulty.noteJumpOffset,
				beatmapDataFilename: difficulty.fileName,
				lightshowDataFilename: lightsFileName(difficulty.fileName),
				customData: customDataV4(difficulty)
			};
		}),
		customData: {
			...customDataOf(info),
			[olderDetailsKey]: Object.fromEntries(olderDetails.map((name) => [name, info[name]]))
		}
	};
}
