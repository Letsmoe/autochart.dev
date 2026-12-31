import { describe, expect, it } from 'vitest';
import { beatmapOf, down, every, left, note, right, run, up } from '../notation.ts';
import { melodyBeats, songs } from '../songs.ts';
import { messages } from './checking.ts';
import { oneVoice } from './oneVoice.ts';

const turns = [down, down, up, up];
const melody = melodyBeats(songs.duet);

function mapped(beats: number[]) {
	return beatmapOf({ notes: run(beats, [right, left], turns) });
}

describe('pick who you follow', () => {
	it('accepts the drums, which the shipped solution follows', () => {
		expect(messages(oneVoice, oneVoice.solution())).toEqual([]);
	});

	it('accepts the melody, and a change of mind between bars', () => {
		const changing = [...every(1, 4, 8), ...melody.filter((beat) => beat >= 8)];
		expect(messages(oneVoice, mapped(melody))).toEqual([]);
		expect(messages(oneVoice, mapped(changing))).toEqual([]);
	});

	it('points at a note where nothing plays', () => {
		const stray = note(4.25, left, 0, 1);
		const beatmap = beatmapOf({ notes: [...oneVoice.solution().notes, stray] });
		expect(messages(oneVoice, beatmap)).toContain('Nothing plays at beat 4.25.');
	});

	it('asks to pick one within a bar', () => {
		const mixed = [4.5, 5, ...every(1, 8, 20)];
		expect(messages(oneVoice, mapped(mixed))).toEqual([
			'Bar 1 mixes drums and melody. Pick one for the whole bar.'
		]);
	});

	it('does not pass empty', () => {
		expect(messages(oneVoice, oneVoice.start())).toContain(
			'Bar 1 is too empty. Catch at least half of what you follow.'
		);
	});
});
