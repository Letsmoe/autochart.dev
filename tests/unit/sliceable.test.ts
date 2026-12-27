import { describe, expect, it } from 'vitest';
import { sliceable } from '../../src/lib/slicing/sliceable.ts';

/** As much of a button as a click on it touches. */
function button() {
	const element = new EventTarget() as unknown as HTMLElement;
	Object.assign(element, {
		dataset: {},
		querySelector: () => ({}),
		getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 32 })
	});
	return element;
}

describe('cut buttons', () => {
	it('stays as it is when used on a page without a blade', () => {
		const element = button();
		sliceable('right')(element);
		element.dispatchEvent(new Event('click'));
		expect(element.dataset.cut).toBeUndefined();
	});
});
