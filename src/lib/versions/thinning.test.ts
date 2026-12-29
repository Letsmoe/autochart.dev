import { describe, expect, it } from 'vitest';
import { versionLimits, type VersionReason } from '#lib/shared/versions.ts';
import { dueReason, thinnedOut } from './thinning';

const minute = 60_000;
const day = 24 * 60 * minute;
/** Noon, so that the versions of the last minutes are of one day. */
const now = 1000 * day + day / 2;

interface Options {
	reason?: VersionReason;
	contentBytes?: number;
}

function version(id: string, createdAt: number, options: Options = {}) {
	const { reason = 'session', contentBytes = 1000 } = options;
	return { id, createdAt, reason, contentBytes };
}

describe('dueReason', () => {
	it('keeps the state before the first change and after a pause', () => {
		expect(dueReason({ lastKeptAt: undefined, lastChangeAt: undefined }, now, false)).toBe(
			'session'
		);
		const paused = { lastKeptAt: now - 40 * minute, lastChangeAt: now - 31 * minute };
		expect(dueReason(paused, now, false)).toBe('session');
	});

	it('keeps the state before a large change and after half an hour of work', () => {
		const working = { lastKeptAt: now - 5 * minute, lastChangeAt: now - minute };
		expect(dueReason(working, now, false)).toBeUndefined();
		expect(dueReason(working, now, true)).toBe('change');
		const long = { lastKeptAt: now - 30 * minute, lastChangeAt: now - minute };
		expect(dueReason(long, now, false)).toBe('session');
	});
});

describe('thinnedOut', () => {
	it('keeps the newest ones and one of every earlier day', () => {
		const newest = Array.from({ length: versionLimits.newestAutomatic }, (_, index) =>
			version(`new-${index}`, now - index * minute)
		);
		const older = [
			version('yesterday-late', now - day + minute),
			version('yesterday-early', now - day),
			version('earlier', now - 5 * day)
		];

		expect(thinnedOut([...older, ...newest])).toEqual(['yesterday-early']);
	});

	it('keeps no more automatic versions than the limit', () => {
		const days = Array.from({ length: versionLimits.automaticPerLevel + 2 }, (_, index) =>
			version(`day-${index}`, now - index * day)
		);
		expect(thinnedOut(days)).toEqual(['day-25', 'day-26']);
	});

	it('gives up old automatic versions for the size of a level, never named ones', () => {
		const contentBytes = 4_000_000;
		const versions = [
			version('named', now - 2 * day, { reason: 'named', contentBytes }),
			version('new', now, { contentBytes }),
			version('old', now - day, { contentBytes })
		];
		expect(thinnedOut(versions)).toEqual(['old']);
	});
});
