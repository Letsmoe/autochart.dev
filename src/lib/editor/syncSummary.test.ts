import { expect, test } from 'vitest';
import type { LevelSync, SyncedHeadset } from '#lib/shared/headsets.ts';
import { summaryOf } from './syncSummary';

function syncWith(...states: SyncedHeadset['state'][]): LevelSync {
	return { level: 'ready', headsets: states.map((state, index) => ({ id: String(index), state })) };
}

test('is up to date once one headset has the level as it is now', () => {
	expect(summaryOf(syncWith('current'), true)).toEqual({
		isCurrent: true,
		text: 'Up to date on your headset'
	});
	expect(summaryOf(syncWith('current', 'missing'), true)).toEqual({
		isCurrent: true,
		text: 'Up to date on 1 of 2 headsets'
	});
});

test('is not up to date with changes that are not saved, or without an answer', () => {
	expect(summaryOf(syncWith('current'), false).isCurrent).toBe(false);
	expect(summaryOf(undefined, true).isCurrent).toBe(false);
});

test('tells an older version from none', () => {
	expect(summaryOf(syncWith('missing', 'outdated'), true).text).toContain('older version');
	expect(summaryOf(syncWith('missing'), true).text).toContain('Not on your headset');
	expect(summaryOf({ level: 'missing', headsets: [] }, true).isCurrent).toBe(false);
});
