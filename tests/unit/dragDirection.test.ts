import { describe, expect, it } from 'vitest';
import { aimOfDrag } from '#lib/editor/dragDirection.ts';

describe('direction of a drag', () => {
	it.each([
		['up', 0, -50, 0],
		['down', 0, 50, 1],
		['left', -50, 0, 2],
		['right', 50, 0, 3],
		['up left', -40, -40, 4],
		['up right', 40, -40, 5],
		['down left', -40, 40, 6],
		['down right', 40, 40, 7],
		['nearly left, from below', -50, 8, 2]
	])('is %s', (_name, x, y, direction) => {
		expect(aimOfDrag(x, y, false)).toEqual({ direction, angleOffset: 0 });
	});

	it('is none for a click with a shaky hand', () => {
		expect(aimOfDrag(6, -5, false)).toBeUndefined();
	});

	it('keeps the angle of a fine one', () => {
		// 20 degrees to the right of straight down
		expect(aimOfDrag(36.4, 100, true)).toEqual({ direction: 1, angleOffset: 20 });
	});
});
