import { describe, expect, it } from 'vitest';
import { difficultyKey, fitOf, skillOf, starsManaged, type DifficultyPlay } from './ownDifficulty';

const now = new Date('2026-12-15T12:00:00Z');
const day = 86_400_000;

function play(chartId: string, changes: Partial<DifficultyPlay> = {}): DifficultyPlay {
	const usual = { stars: 4, accuracy: 0.9, missCount: 0, noteCount: 200, playedAt: now };
	return { chartId, ...usual, ...changes };
}

function plays(count: number, changes: Partial<DifficultyPlay> = {}): DifficultyPlay[] {
	return Array.from({ length: count }, (_, index) => play(`chart${index}`, changes));
}

function starsOfSkill(list: DifficultyPlay[]): number {
	const skill = skillOf(list, now);
	if (!skill.isKnown) throw new Error('No skill');
	return skill.stars;
}

describe('starsManaged', () => {
	it('counts a steady play at the stars of its chart', () => {
		expect(starsManaged(play('a'))).toBe(4);
	});

	it('moves up with accuracy and down with misses, within limits', () => {
		expect(starsManaged(play('a', { accuracy: 0.95 }))).toBeCloseTo(4.5);
		expect(starsManaged(play('a', { accuracy: 1 }))).toBeCloseTo(4.75);
		expect(starsManaged(play('a', { accuracy: 0.8 }))).toBeCloseTo(3);
		expect(starsManaged(play('a', { missCount: 14 }))).toBeCloseTo(3.5);
		expect(starsManaged(play('a', { accuracy: 0.2, missCount: 200 }))).toBe(1);
		expect(starsManaged(play('a', { stars: 0.5, accuracy: 0.2 }))).toBe(0);
	});
});

describe('skillOf', () => {
	it('says nothing below five different charts', () => {
		expect(skillOf([], now)).toEqual({ isKnown: false, playsNeeded: 5 });
		expect(skillOf(plays(3), now)).toEqual({ isKnown: false, playsNeeded: 2 });
		const repeated = Array.from({ length: 20 }, () => play('same'));
		expect(skillOf(repeated, now)).toEqual({ isKnown: false, playsNeeded: 4 });
	});

	it('leaves out plays older than a year', () => {
		const old = plays(5, { playedAt: new Date(now.getTime() - 366 * day) });
		expect(skillOf(old, now)).toEqual({ isKnown: false, playsNeeded: 5 });
	});

	it('takes the best play of a chart', () => {
		const list = [...plays(5), play('chart0', { accuracy: 0.6 })];
		expect(starsOfSkill(list)).toBe(4);
	});

	it('is not pulled down by a few warm-ups', () => {
		const warmUps = [play('easy1', { stars: 1 }), play('easy2', { stars: 1 })];
		expect(starsOfSkill([...plays(5), ...warmUps])).toBe(4);
	});

	it('is not raised by a single lucky play', () => {
		expect(starsOfSkill([...plays(5), play('lucky', { stars: 9 })])).toBe(4);
	});

	it('weighs recent plays more', () => {
		const playedAt = new Date(now.getTime() - 300 * day);
		const before = plays(5, { stars: 8, playedAt });
		const lately = plays(5).map((known) => ({ ...known, chartId: `new${known.chartId}` }));
		expect(starsOfSkill([...before, ...lately])).toBe(4);
	});
});

describe('fitOf', () => {
	it('calls levels around the skill right', () => {
		expect(fitOf(2.9, 4)).toBe('easy');
		expect(fitOf(3, 4)).toBe('right');
		expect(fitOf(4.75, 4)).toBe('right');
		expect(fitOf(4.8, 4)).toBe('hard');
	});

	it('names a difficulty by characteristic and name', () => {
		expect(difficultyKey({ characteristic: 'Standard', name: 'Hard' })).toBe('Standard/Hard');
	});
});
