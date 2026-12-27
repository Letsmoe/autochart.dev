import { describe, expect, it } from 'vitest';
import { luminanceOf, visibleColor } from '#lib/preview/visibleColor.ts';

describe('visibleColor', () => {
	it('keeps colours that are light enough', () => {
		expect(visibleColor('#ff9a3c')).toBe('#ff9a3c');
		expect(visibleColor('#ffffff')).toBe('#ffffff');
	});

	it.each(['#000000', '#101010', '#2a1e33', '#00003c', '#3b0a0a', '#0000ff'])(
		'lightens %s until it shows',
		(color) => {
			expect(luminanceOf(visibleColor(color))).toBeGreaterThan(0.29);
		}
	);

	it('keeps the hue', () => {
		const lightened = visibleColor('#3b0a0a');
		const [red, green, blue] = [1, 3, 5].map((start) =>
			parseInt(lightened.slice(start, start + 2), 16)
		);
		expect(red).toBeGreaterThan(green + 60);
		expect(green).toBe(blue);
	});
});
