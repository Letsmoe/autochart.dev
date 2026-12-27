import { describe, expect, it } from 'vitest';
import { formatAge } from '#lib/components/site/formatting.ts';

describe('age of comments and levels', () => {
	const now = Date.parse('2026-06-15T12:00:00Z');
	const age = (value: string) => formatAge(value, now);

	it('uses the largest unit that fits', () => {
		expect(age('2026-06-15T11:59:30Z')).toBe('just now');
		expect(age('2026-06-15T11:55:00Z')).toBe('5 minutes ago');
		expect(age('2026-06-14T11:00:00Z')).toBe('yesterday');
		expect(age('2024-06-01T12:00:00Z')).toBe('2 years ago');
	});

	it('takes a clock that is slightly behind', () => {
		expect(age('2026-06-15T12:00:05Z')).toBe('just now');
	});
});
