import { describe, expect, it } from 'vitest';
import { lessons } from './lessons/index.ts';
import { dismissOffer, doneLessons, isOffered, markDone, nextLesson } from './progress.ts';

function memory() {
	const kept = new Map<string, string>();
	return {
		getItem: (key: string) => kept.get(key) || null,
		setItem: (key: string, value: string) => void kept.set(key, value)
	};
}

describe('progress', () => {
	it('keeps each done lesson once', () => {
		const storage = memory();
		markDone(storage, 'flow');
		markDone(storage, 'flow');
		expect(doneLessons(storage)).toEqual(['flow']);
		expect(nextLesson(lessons, doneLessons(storage))?.id).toBe('on-the-beat');
	});

	it('survives what it cannot read', () => {
		const storage = memory();
		storage.setItem('learn-done', '{broken');
		expect(doneLessons(storage)).toEqual([]);
	});

	it('offers the lessons until dismissed or begun', () => {
		const dismissed = memory();
		expect(isOffered(dismissed)).toBe(true);
		dismissOffer(dismissed);
		expect(isOffered(dismissed)).toBe(false);
		const begun = memory();
		markDone(begun, 'flow');
		expect(isOffered(begun)).toBe(false);
	});
});
