import { describe, expect, it } from 'vitest';
import { cellHeight, cellX, hitZ } from './noteMotion';
import { cutsOf, SaberPath, swingsOf, type Point, type SaberPose, type Swing } from './saberMotion';
import type { TimedArc, TimedNote } from './timeline';

const up = 0;
const down = 1;
const right = 3;
const dot = 8;

function note(seconds: number, direction: number, x = 1, y = 0): TimedNote {
	const plain = { beat: seconds, x, y, color: 0, direction, angleOffset: 0 };
	return { seconds, hand: 'left', note: plain };
}

function arc(seconds: number, endSeconds: number): TimedArc {
	const ends = { x: 1, y: 0, tailX: 0, tailY: 2, direction: up, tailDirection: up };
	const plain = { beat: seconds, tailBeat: endSeconds, color: 0, midAnchor: 0 };
	const bends = { headMultiplier: 1, tailMultiplier: 1 };
	return { seconds, endSeconds, hand: 'left', arc: { ...plain, ...ends, ...bends } };
}

function leftPath(swings: Swing[]): SaberPath {
	return new SaberPath(swings, [], 'left');
}

function onBlade({ grip, blade }: SaberPose, length: number): Point {
	return {
		x: grip.x + blade.x * length,
		y: grip.y + blade.y * length,
		z: grip.z + blade.z * length
	};
}

/** How far the blade, one metre long, passes from the middle of a cell where notes are cut. */
function distanceFromCell(pose: SaberPose, column: number, row: number): number {
	const distances = Array.from({ length: 101 }, (_, step) => {
		const { x, y, z } = onBlade(pose, step / 100);
		return Math.hypot(x - cellX(column), y - cellHeight(row), z - hitZ);
	});
	return Math.min(...distances);
}

function farthestStep(path: SaberPath, from: number, until: number, step: number): number {
	let farthest = 0;
	for (let seconds = from; seconds < until; seconds += step) {
		const before = onBlade(path.at(seconds), 1);
		const after = onBlade(path.at(seconds + step), 1);
		const moved = Math.hypot(before.x - after.x, before.y - after.y, before.z - after.z);
		farthest = Math.max(farthest, moved);
	}
	return farthest;
}

describe('the sabers of the preview', () => {
	it('go through every note at its moment', () => {
		const notes = [note(1, down), note(1.2, up, 0, 2), note(1.5, right, 2, 1), note(4, down, 3)];
		const path = leftPath(swingsOf(notes));
		for (const { seconds, note: cut } of notes) {
			expect(distanceFromCell(path.at(seconds), cut.x, cut.y)).toBeLessThan(0.2);
		}
	});

	it('swing from above the note to far below it', () => {
		const path = leftPath(swingsOf([note(1, down)]));
		const before = onBlade(path.at(0.9), 1);
		const after = onBlade(path.at(1.1), 1);
		expect(before.y - after.y).toBeGreaterThan(1);
	});

	it('never jump, whatever follows', () => {
		const notes = [
			note(1, down),
			note(1.12, up),
			note(1.5, up, 0, 2),
			note(3.3, dot),
			note(5.2, down)
		];
		const path = leftPath(swingsOf(notes, [arc(1.5, 2.4)]));
		expect(farthestStep(path, 0, 7, 0.0005)).toBeLessThan(0.04);
	});

	it('follow long arcs, also to an end without a note', () => {
		const swings = swingsOf([note(1, up)], [arc(1, 3)]);
		expect(swings.map((swing) => swing.seconds)).toEqual([1, 3]);
		const path = leftPath(swings);
		expect(distanceFromCell(path.at(2), 0.5, 1)).toBeLessThan(0.6);
		expect(distanceFromCell(path.at(3), 0, 2)).toBeLessThan(0.2);
	});

	it('cut notes of one moment in one swing through their middle', () => {
		const notes = [note(1, down, 1, 0), note(1, down, 1, 2)];
		const swings = swingsOf(notes);
		expect(swings).toHaveLength(1);
		expect(swings[0].y).toBeCloseTo((cellHeight(0) + cellHeight(2)) / 2);
		expect(cutsOf(notes, swings).map((cut) => cut.y)).toEqual([cellHeight(0), cellHeight(2)]);
	});

	it.each([
		['without any notes', []],
		['long after the last note', [note(1, down)]]
	])('are held in front of the player %s', (_, notes) => {
		const { grip, blade } = leftPath(swingsOf(notes)).at(5);
		expect(grip.x).toBeLessThan(0);
		expect(blade.z).toBeLessThan(-0.5);
	});
});
