import { describe, expect, it } from 'vitest';
import { parsePlaylistDetails } from './playlistInput';

describe('parsePlaylistDetails', () => {
	it('trims the texts and is private unless told otherwise', () => {
		expect(parsePlaylistDetails({ title: '  Warm   up ' })).toEqual({
			title: 'Warm up',
			description: '',
			visibility: 'private'
		});
	});

	it('counts an emoji as one character', () => {
		expect(parsePlaylistDetails({ title: '🎵'.repeat(60) }).title).toHaveLength(120);
	});

	it.each([
		{},
		{ title: '   ' },
		{ title: 'a'.repeat(61) },
		{ title: 'a', description: 'b'.repeat(301) },
		{ title: 'a', description: 5 },
		{ title: 'a', visibility: 'draft' }
	])('refuses %j', (fields) => {
		expect(() => parsePlaylistDetails(fields)).toThrow();
	});
});
