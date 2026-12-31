import { describe, expect, it } from 'vitest';
import { any, beatmapOf, down, every, left, note, right, run, up } from '../notation.ts';
import { CutDirection } from '#lib/level/index.ts';
import { messages } from './checking.ts';
import { flow } from './flow.ts';

const beats = every(1, 4, 16);

describe('swing there and back', () => {
	it('accepts the shipped solution', () => {
		expect(messages(flow, flow.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		const startingUp = run(beats, [right, left], [up, up, down, down]);
		const slanted = run(
			beats,
			[right, left],
			[CutDirection.downRight, CutDirection.downLeft, CutDirection.upLeft, CutDirection.upRight]
		);
		expect(messages(flow, beatmapOf({ notes: startingUp }))).toEqual([]);
		expect(messages(flow, beatmapOf({ notes: slanted }))).toEqual([]);
	});

	it('says where a hand swings down twice', () => {
		expect(messages(flow, flow.start())).toContain(
			'Your right hand has to go down twice at beat 6.'
		);
	});

	it('counts a dot as the swing back', () => {
		const notes = run(beats, [right, left], [down, down, any, any, up, up, down, down]);
		expect(messages(flow, beatmapOf({ notes }))).toContain(
			'Your right hand has to go up twice at beat 8.'
		);
	});

	it('does not take dots for an answer', () => {
		const notes = run(beats, [right, left]);
		expect(messages(flow, beatmapOf({ notes }))).toContain(
			'Give at least 10 notes an arrow. Dots don’t count here.'
		);
	});

	it('notices sabers that crash into each other', () => {
		const clash = [
			note(17, left, 1, 0, CutDirection.right),
			note(17, right, 2, 0, CutDirection.left)
		];
		const beatmap = beatmapOf({ notes: [...flow.solution().notes, ...clash] });
		expect(messages(flow, beatmap)).toContain('Your sabers crash into each other at beat 17.');
	});
});
