import { describe, expect, it } from 'vitest';
import { movedBy } from './playlists';

describe('movedBy', () => {
	it('moves an item up and down', () => {
		expect(movedBy(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
		expect(movedBy(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
	});

	it('leaves the list as it is past either end', () => {
		expect(movedBy(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
		expect(movedBy(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
		expect(movedBy(['a', 'b'], -1, 1)).toEqual(['a', 'b']);
	});
});
