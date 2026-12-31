import { describe, expect, it } from 'vitest';
import { beatmapOf, every, left, right, run } from '../notation.ts';
import { breathingRoom } from './breathingRoom.ts';
import { messages } from './checking.ts';

function mapped(beats: number[]) {
	return beatmapOf({ notes: run(beats, [right, left]) });
}

describe('let them breathe', () => {
	it('accepts the shipped solution', () => {
		expect(messages(breathingRoom, breathingRoom.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		const silentBreak = [...every(1, 4, 12), ...every(1, 20, 28)];
		const lighter = [4, 5, 6, 8, 9, 10, 12, 14, 16, ...every(1, 20, 26), 27];
		expect(messages(breathingRoom, mapped(silentBreak))).toEqual([]);
		expect(messages(breathingRoom, mapped(lighter))).toEqual([]);
	});

	it('says that the quiet part is too full', () => {
		expect(messages(breathingRoom, breathingRoom.start())).toContain(
			'The music calms down at beat 12, but you have 16 notes there. Keep 3 at most.'
		);
	});

	it('says that a loud part is too empty', () => {
		const found = messages(breathingRoom, mapped(every(1, 4, 12)));
		expect(found).toEqual(['Too empty for the loud part from beat 20 to beat 28: 0 notes.']);
	});
});
