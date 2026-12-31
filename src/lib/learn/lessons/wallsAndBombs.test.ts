import { describe, expect, it } from 'vitest';
import { beatmapOf, bomb, wall } from '../notation.ts';
import type { Bomb, Wall } from '#lib/level/index.ts';
import { messages } from './checking.ts';
import { wallsAndBombs } from './wallsAndBombs.ts';

function built(walls: Wall[], bombs: Bomb[] = [bomb(7, 3, 2)]) {
	return beatmapOf({ notes: wallsAndBombs.start().notes, walls, bombs });
}

describe('walls with a reason', () => {
	it('accepts the shipped solution', () => {
		expect(messages(wallsAndBombs, wallsAndBombs.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		const duck = { beat: 9, x: 0, y: 2, width: 4, height: 3, duration: 0.5 };
		expect(messages(wallsAndBombs, built([wall(9, 2), wall(13, 0)]))).toEqual([]);
		expect(messages(wallsAndBombs, built([duck, wall(15, 1, 0.5)]))).toEqual([]);
	});

	it('finds the trapped note and the bomb in the swing', () => {
		const found = messages(wallsAndBombs, wallsAndBombs.start());
		expect(found).toContain('A note or bomb is inside a wall.');
		expect(found).toContain('Your right saber swings into the bomb at beat 16.5.');
	});

	it('wants walls that move the player', () => {
		const found = messages(wallsAndBombs, built([wall(9, 0), wall(13, 3)]));
		expect(found).toEqual(['No wall makes you move. Put one in column 2 or 3.']);
	});

	it('refuses to block both middle columns', () => {
		const found = messages(wallsAndBombs, built([wall(9, 1), wall(9, 2)]));
		expect(found).toContain('There is nowhere to stand at beat 9.');
	});

	it('finds notes hidden behind a wall', () => {
		const behind = { ...wallsAndBombs.start().notes[0], beat: 9.5, x: 3 };
		const beatmap = built([wall(9, 2), wall(13, 0)]);
		beatmap.notes = [...beatmap.notes, behind];
		expect(messages(wallsAndBombs, beatmap)).toContain('The note at beat 9.5 is behind a wall.');
	});
});
