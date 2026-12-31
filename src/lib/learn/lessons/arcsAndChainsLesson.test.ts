import { describe, expect, it } from 'vitest';
import { arc, beatmapOf, chain } from '../notation.ts';
import { arcsAndChainsLesson } from './arcsAndChainsLesson.ts';
import { messages } from './checking.ts';

const notes = arcsAndChainsLesson.start().notes;

function joined(head: number, tail: number, chained: number) {
	return beatmapOf({
		notes,
		arcs: [arc(notes[head], notes[tail])],
		chains: [chain(notes[chained])]
	});
}

describe('arcs and chains', () => {
	it('accepts the shipped solution', () => {
		expect(messages(arcsAndChainsLesson, arcsAndChainsLesson.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		expect(messages(arcsAndChainsLesson, joined(2, 3, 7))).toEqual([]);
		expect(messages(arcsAndChainsLesson, joined(4, 5, 6))).toEqual([]);
	});

	it('asks for both', () => {
		expect(messages(arcsAndChainsLesson, arcsAndChainsLesson.start())).toEqual([
			'Add an arc over one of the long melody notes.',
			'Make one note into a chain.'
		]);
	});

	it('refuses an arc that runs past the held note', () => {
		expect(messages(arcsAndChainsLesson, joined(0, 4, 6))).toContain(
			'No long note is held at beat 4. Arcs need one.'
		);
	});

	it('keeps the hand of an arc free', () => {
		const beatmap = joined(0, 1, 6);
		beatmap.notes = [...notes, { ...notes[1], beat: 5, x: 3 }];
		expect(messages(arcsAndChainsLesson, beatmap)).toContain(
			'Your right hand holds an arc, but has a note at beat 5.'
		);
	});
});
