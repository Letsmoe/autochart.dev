import { describe, expect, it } from 'vitest';
import { withTagsIn } from './tagText';

describe('tags as text', () => {
	it('adds what was typed in small letters and leaves out empty words', () => {
		expect(withTagsIn([], ' , Fast,, my own ')).toEqual(['fast', 'my own']);
	});

	it('has each tag only once', () => {
		expect(withTagsIn(['rock'], 'fun, Rock')).toEqual(['rock', 'fun']);
	});

	it('takes no more than the limit', () => {
		expect(withTagsIn(['rock'], 'fun, fast', 2)).toEqual(['rock', 'fun']);
	});
});
