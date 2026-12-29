import { describe, expect, it } from 'vitest';
import type { LevelRow } from '#lib/server/levels/levelRecords.ts';
import { creditLine, creditText } from '#lib/shared/clips/clipRights.ts';
import { clipRightsOf } from './clipRights';

function level(changes: Partial<Record<keyof LevelRow, unknown>> = {}): LevelRow {
	return {
		songName: 'Made Up',
		songAuthorName: 'Nobody',
		songLicence: 'ccBy4',
		songSource: 'https://example.org/song',
		levelAuthorName: 'Mapper',
		ownerName: 'Owner',
		visibility: 'public',
		moderation: 'visible',
		takenDown: false,
		filesPurged: false,
		ownerSuspended: false,
		...changes
	} as LevelRow;
}

describe('clipRightsOf', () => {
	it.each(['cc0', 'ccBy3', 'ccBy4', 'ccBySa4'])('allows %s', (songLicence) => {
		expect(clipRightsOf(level({ songLicence }))).toBeDefined();
	});

	it.each(['own', 'permission', 'ccByNc4', 'ccByNd4', '', undefined, 'toString'])(
		'refuses %s',
		(songLicence) => {
			expect(clipRightsOf(level({ songLicence }))).toBeUndefined();
		}
	);

	it('needs attribution for CC BY, not for CC0', () => {
		expect(clipRightsOf(level())?.needsAttribution).toBe(true);
		expect(clipRightsOf(level({ songLicence: 'cc0' }))?.needsAttribution).toBe(false);
	});

	it('refuses an attribution licence without somebody to credit', () => {
		expect(clipRightsOf(level({ songAuthorName: '' }))).toBeUndefined();
		expect(clipRightsOf(level({ songSource: '' }))).toBeUndefined();
	});

	it.each([
		{ takenDown: true },
		{ visibility: 'draft' },
		{ moderation: 'hidden' },
		{ ownerSuspended: true },
		{ filesPurged: true }
	])('refuses a level that not everybody can open: %o', (changes) => {
		expect(clipRightsOf(level(changes))).toBeUndefined();
	});
});

describe('credits', () => {
	it('names song, artist and licence', () => {
		const rights = clipRightsOf(level({ songLicence: 'ccBySa4' }));
		if (rights === undefined) throw new Error('No rights');
		expect(creditLine(rights)).toBe('Made Up · Nobody · CC BY-SA 4.0');
		const text = creditText(rights, 'https://autochart.dev/levels/abc');
		expect(text).toContain('https://creativecommons.org/licenses/by-sa/4.0/');
		expect(text).toContain('https://example.org/song');
		expect(text).toContain('This video is shared under CC BY-SA 4.0.');
		expect(text).toContain('Level by Mapper: https://autochart.dev/levels/abc');
	});
});
