import { describe, expect, it } from 'vitest';
import { shownPages } from '#lib/components/ui/pageNumbers.ts';

describe('page numbers', () => {
	it('shows every page while they fit', () => {
		expect(shownPages(1, 1)).toEqual([1]);
		expect(shownPages(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
	});

	it('leaves gaps between the ends and the current page', () => {
		expect(shownPages(1, 21)).toEqual([1, 2, 3, 4, 5, undefined, 21]);
		expect(shownPages(10, 21)).toEqual([1, undefined, 9, 10, 11, undefined, 21]);
		expect(shownPages(21, 21)).toEqual([1, undefined, 17, 18, 19, 20, 21]);
	});

	it('always offers the page before and after', () => {
		for (let page = 2; page < 21; page++) {
			expect(shownPages(page, 21)).toEqual(expect.arrayContaining([page - 1, page, page + 1]));
			expect(shownPages(page, 21)).toHaveLength(7);
		}
	});
});
