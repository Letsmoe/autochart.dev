/** One text for everything that is the same in a level, however the object was put together. */

/** Finer than any grid, coarse enough to forget rounding. */
const precision = 10_000;

function isObject(value: unknown): value is object {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalized(key: string, value: unknown): unknown {
	if (typeof value === 'number') {
		return Math.round(value * precision) / precision;
	}
	if (!isObject(value)) {
		return value;
	}
	const entries = Object.entries(value);
	if (key === 'unknown' && entries.length === 0) {
		return undefined;
	}
	return Object.fromEntries(entries.sort(([first], [second]) => first.localeCompare(second)));
}

export function stableText(value: unknown): string {
	return String(JSON.stringify(value, normalized));
}
