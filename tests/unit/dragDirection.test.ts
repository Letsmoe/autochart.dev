import { describe, expect, it } from 'vitest';
import { directionOfDrag } from '#lib/editor/dragDirection.ts';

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
		expect(directionOfDrag(x, y)).toBe(direction);
	});

	it('is none for a click with a shaky hand', () => {
		expect(directionOfDrag(6, -5)).toBeUndefined();
	});
});
