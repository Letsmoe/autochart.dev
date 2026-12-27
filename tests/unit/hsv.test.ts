import { expect, test } from 'vitest';
import { hexOfHsv, hsvOfHex, typedHex } from '../../src/lib/components/ui/hsv.ts';

test('a colour stays the same on the way to hue and back', () => {
	const colors = ['#000000', '#ffffff', '#ff2d8e', '#1fd0ff', '#c81414', '#7f8081', '#00ff00'];
	for (const color of colors) {
		expect(hexOfHsv(hsvOfHex(color))).toBe(color);
	}
});

test('hues lie where they are on the colour circle', () => {
	expect(hsvOfHex('#ff0000').hue).toBe(0);
	expect(hsvOfHex('#00ff00').hue).toBe(120);
	expect(hsvOfHex('#0000ff').hue).toBe(240);
	expect(hexOfHsv({ hue: 360, saturation: 1, value: 1 })).toBe('#ff0000');
});

test('a typed colour may be short and without its sign', () => {
	expect(typedHex(' C81414 ')).toBe('#c81414');
	expect(typedHex('#fa0')).toBe('#ffaa00');
	expect(typedHex('#c8141')).toBeUndefined();
	expect(typedHex('red')).toBeUndefined();
});
