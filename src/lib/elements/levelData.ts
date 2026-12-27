/**
 * The saber a mapper recommends for a level. It is kept in the custom data of `Info.dat`, which the game and other
 * tools leave alone. Light shows have files of their own, see `showFiles.ts`.
 */
import { LevelError } from '#lib/level/errors.ts';
import { isObject, type JsonObject } from '#lib/level/json.ts';
import type { Level, LevelInfo, Unknown } from '#lib/level/model.ts';

const saberKey = '_autoChartSaber';
const saberVersion = 1;
const saberIdPattern = /^[a-z0-9]{1,40}$/i;

/** One of the site's own designs, or one that somebody published. */
export interface SaberChoice {
	source: 'own' | 'published';
	id: string;
}

function customDataOf({ unknown }: Pick<LevelInfo, 'unknown'>): JsonObject {
	if (!isObject(unknown._customData)) {
		return {};
	}
	return unknown._customData;
}

function parseSaberChoice(value: unknown): SaberChoice {
	if (!isObject(value) || value.version !== saberVersion || typeof value.id !== 'string') {
		throw new LevelError('The recommended saber of this level is in an unknown format.');
	}
	const { source, id } = value;
	if ((source !== 'own' && source !== 'published') || !saberIdPattern.test(id)) {
		throw new LevelError('The recommended saber of this level is in an unknown format.');
	}
	return { source, id };
}

export function saberOf(level: Level): SaberChoice | undefined {
	const stored = customDataOf(level.info)[saberKey];
	if (stored === undefined) {
		return undefined;
	}
	return parseSaberChoice(stored);
}

function withStoredSaber(info: LevelInfo, saber: SaberChoice | undefined): LevelInfo {
	const data = { ...customDataOf(info) };
	delete data[saberKey];
	if (saber !== undefined) {
		data[saberKey] = { version: saberVersion, ...saber };
	}
	const unknown: Unknown = { ...info.unknown, _customData: data };
	if (Object.keys(data).length === 0) {
		delete unknown._customData;
	}
	return { ...info, unknown };
}

export function withSaber(level: Level, saber: SaberChoice | undefined): Level {
	return { ...level, info: withStoredSaber(level.info, saber) };
}

/** Throws LevelError if the saber is not as the editor writes it. */
export function withCheckedSaber(info: LevelInfo): LevelInfo {
	const stored = customDataOf(info)[saberKey];
	if (stored === undefined) {
		return info;
	}
	return withStoredSaber(info, parseSaberChoice(stored));
}
