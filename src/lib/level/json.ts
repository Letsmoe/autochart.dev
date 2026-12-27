/** Reading untrusted JSON. */
import { LevelError } from './errors';
import type { Unknown } from './model';

export type JsonObject = Record<string, unknown>;

const maxListLength = 200_000;
const byteOrderMark = '\uFEFF';

export function parseJson(bytes: Uint8Array, fileName: string): JsonObject {
	let text = new TextDecoder().decode(bytes);
	if (text.startsWith(byteOrderMark)) {
		text = text.slice(1);
	}
	try {
		return asObject(JSON.parse(text), fileName);
	} catch (failure) {
		if (failure instanceof LevelError) {
			throw failure;
		}
		throw new LevelError(`${fileName} is not valid JSON.`);
	}
}

export function isObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asObject(value: unknown, what: string): JsonObject {
	if (!isObject(value)) {
		throw new LevelError(`${what} does not hold what a level needs.`);
	}
	return value;
}

export function objectList(value: unknown, what: string): JsonObject[] {
	if (value === undefined || value === null) {
		return [];
	}
	if (!Array.isArray(value)) {
		throw new LevelError(`${what} should be a list.`);
	}
	if (value.length > maxListLength) {
		throw new LevelError(`${what} has too many entries.`);
	}
	return value.map((entry) => asObject(entry, what));
}

/** Booleans count as 0 and 1: flags such as a boost event's are written either way. */
export function numberOr(value: unknown, fallback: number): number {
	if (typeof value === 'boolean') {
		return Number(value);
	}
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return fallback;
	}
	return value;
}

export function stringOr(value: unknown, fallback: string): string {
	if (typeof value !== 'string') {
		return fallback;
	}
	return value;
}

/** The entries of an object that are not among the known keys. */
export function unknownFields(source: JsonObject, knownKeys: readonly string[]): Unknown {
	const known = new Set(knownKeys);
	return Object.fromEntries(Object.entries(source).filter(([key]) => !known.has(key)));
}
