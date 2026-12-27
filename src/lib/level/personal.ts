/** Fields kept from other tools can name folders on somebody's PC, which holds their user name. */
import { isObject, type JsonObject } from './json';

const localPath = /^(file:|[a-z]:[\\/]|\\\\|~\/|\/(home|users|storage|mnt|media|volumes)\/)/i;
const maxDepth = 32;

export function isLocalPath(text: string): boolean {
	return localPath.test(text);
}

function cleaned(value: unknown, depth: number): unknown {
	if (typeof value === 'string' && isLocalPath(value)) {
		return '';
	}
	if (depth >= maxDepth) {
		return null;
	}
	if (Array.isArray(value)) {
		return value.map((entry) => cleaned(entry, depth + 1));
	}
	if (!isObject(value)) {
		return value;
	}
	return Object.fromEntries(
		Object.entries(value).map(([key, entry]) => [key, cleaned(entry, depth + 1)])
	);
}

export function withoutLocalPaths(file: JsonObject): JsonObject {
	return cleaned(file, 0) as JsonObject;
}
