import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { songs } from '../songs.ts';
import { lessons } from './index.ts';
import { messages } from './checking.ts';

describe.each(lessons)('$id', (lesson) => {
	it('has its song, and a task that is not yet done', () => {
		expect(existsSync(`static/learn/${lesson.song}.ogg`)).toBe(true);
		expect(songs[lesson.song]).toBeDefined();
		expect(messages(lesson, lesson.start())).not.toEqual([]);
	});

	it('plays a clip with nothing wrong in it', () => {
		const flaws = messages(lesson, lesson.example()).filter((message) =>
			/inside a wall|share one place|swings into|crash into|twice/.test(message)
		);
		expect(flaws).toEqual([]);
	});
});
