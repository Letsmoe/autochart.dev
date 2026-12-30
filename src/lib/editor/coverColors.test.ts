import { describe, expect, it } from 'vitest';
import { colorsOfPixels, type Rgb } from './coverColors';

function area(count: number, r: number, g: number, b: number): Rgb[] {
	return Array.from({ length: count }, () => ({ r, g, b }));
}

describe('the colours of a cover', () => {
	it('gives the notes two colours of the picture', () => {
		const colors = colorsOfPixels([
			...area(500, 0.8, 0.1, 0.1),
			...area(100, 0.8, 0.4, 0.1),
			...area(15, 0.1, 0.6, 0.8)
		]);
		expect(colors.saberLeft.r).toBe(1);
		expect(colors.saberLeft.g).toBeLessThan(0.35);
		expect(colors.saberRight.b).toBe(1);
		expect(colors.saberRight.r).toBeLessThan(0.35);
	});

	it('keeps the strongest colour on the notes when there is only one', () => {
		const onBlue = colorsOfPixels(area(100, 0.1, 0.4, 0.7));
		expect(onBlue.saberRight.b).toBe(1);
		expect(onBlue.saberLeft.r).toBe(1);
		expect(onBlue.environmentLeft).toEqual(onBlue.saberRight);
		const onOrange = colorsOfPixels(area(100, 0.8, 0.4, 0.1));
		expect(onOrange.saberLeft.r).toBe(1);
		expect(onOrange.saberRight.b).toBe(1);
	});

	it('gives a black and white picture greys that can be told apart', () => {
		const pictures = [
			area(100, 0, 0, 0),
			[...area(50, 0, 0, 0), ...area(50, 1, 1, 1)],
			[...area(999, 0.9, 0.9, 0.9), ...area(1, 1, 0, 0)]
		];
		for (const picture of pictures) {
			const { saberLeft, saberRight, ...lights } = colorsOfPixels(picture);
			expect(saberLeft.r - saberRight.r).toBeGreaterThan(0.3);
			for (const { r, g, b } of [saberLeft, saberRight, ...Object.values(lights)]) {
				expect([g, b]).toEqual([r, r]);
				expect(r).toBeGreaterThan(0.1);
			}
		}
	});
});
