import { describe, expect, it } from 'vitest';
import { elementRows, groupsAroundAll } from '../../src/lib/editor/elementRows';
import { emptyShow, type ElementShow } from '../../src/lib/elements/model';

const show: ElementShow = {
	...emptyShow,
	elements: ['a', 'b', 'c'].map((id) => ({ id, kind: 'dot' })),
	groups: [
		{ id: 'inner', members: ['b'] },
		{ id: 'outer', members: ['a', 'inner'] }
	]
};

function rowsWith(openIds: string[], most = 100): string[] {
	const rows = elementRows(show, new Set(openIds), most);
	return rows.map(({ thing, depth }) => `${depth} ${thing.id}`);
}

describe('the tree of light elements', () => {
	it('shows what is outermost', () => {
		expect(rowsWith([]).toSorted()).toEqual(['0 c', '0 outer']);
	});

	it('shows the contents right after an open group', () => {
		const rows = rowsWith(['outer']);
		const first = rows.indexOf('0 outer');
		expect(rows.slice(first, first + 3)).toEqual(['0 outer', '1 a', '1 inner']);
		expect(rows).not.toContain('2 b');
	});

	it('knows which groups to open to show something', () => {
		expect(rowsWith(groupsAroundAll(show, ['b']))).toContain('2 b');
	});

	it('stops at the most it may show', () => {
		expect(rowsWith(['outer', 'inner'], 2)).toHaveLength(2);
	});
});
