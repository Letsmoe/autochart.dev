import { describe, expect, it } from 'vitest';
import { hotkeyPattern } from '#lib/shared/hotkeys.ts';
import { belongsToBrowser, keyLabel, keyOfPress, printedOn } from './keys';

function press(code: string, key: string, held: Partial<KeyboardEvent> = {}) {
	const nothingHeld = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
	return { ...nothingHeld, code, key, ...held };
}

describe('names of keys', () => {
	it('goes by the place of a key, but by the letter with Ctrl', () => {
		// On a German keyboard Y and Z are swapped
		expect(keyOfPress(press('KeyZ', 'y'))).toBe('KeyZ');
		expect(keyOfPress(press('KeyY', 'z', { ctrlKey: true }))).toBe('Ctrl+KeyZ');
		expect(keyOfPress(press('KeyZ', 'z', { metaKey: true }))).toBe('Ctrl+KeyZ');
	});

	it('names held keys in the order that can be saved', () => {
		const key = keyOfPress(press('ArrowUp', 'ArrowUp', { altKey: true, shiftKey: true }));
		expect(key).toBe('Shift+Alt+ArrowUp');
		expect(key).toMatch(hotkeyPattern);
	});

	it('learns what is printed on a key only from a plain press', () => {
		expect(printedOn(press('BracketLeft', 'ü'))).toBe('Ü');
		expect(printedOn(press('Digit1', '!', { shiftKey: true }))).toBeUndefined();
		expect(printedOn(press('Enter', 'Enter'))).toBeUndefined();
		expect(printedOn(press('Space', ' '))).toBeUndefined();
	});

	it('writes keys like the keyboard of the user', () => {
		const german = { KeyZ: 'Y', BracketLeft: 'Ü' };
		expect(keyLabel('KeyZ', german)).toBe('Y');
		expect(keyLabel('Ctrl+KeyZ', german)).toBe('Ctrl+Z');
		expect(keyLabel('BracketLeft', {})).toBe('[');
		expect(keyLabel('Shift+ArrowLeft', {})).toBe('Shift+←');
	});

	it('knows the keys a browser keeps', () => {
		expect(belongsToBrowser('Ctrl+KeyW')).toBe(true);
		expect(belongsToBrowser('KeyW')).toBe(false);
	});
});
