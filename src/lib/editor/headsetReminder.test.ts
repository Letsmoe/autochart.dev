import { expect, test } from 'vitest';
import { needsHeadsetReminder, rememberHeadsetReminder } from './headsetReminder';

function emptyStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value)
	};
}

test('reminds once', () => {
	const storage = emptyStorage();
	expect(needsHeadsetReminder(storage, false)).toBe(true);
	rememberHeadsetReminder(storage);
	expect(needsHeadsetReminder(storage, false)).toBe(false);
});

test('leaves those alone who have linked a headset', () => {
	expect(needsHeadsetReminder(emptyStorage(), true)).toBe(false);
});
