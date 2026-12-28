import { expect, it } from 'vitest';
import type { StageTable } from './measuredTable';
import { polishedFloors } from './polishedFloors';

const straight = [0, 0, 0, 1];

function tableOf(solids: number[][]): StageTable {
	return {
		nodes: [{ parent: -1, at: [0, 0, 0] }],
		shapes: [['box']],
		looks: [{ kind: 'mirror' }, { kind: 'solid' }],
		solids
	} as unknown as StageTable;
}

it('finds flat polished parts at the height of the track only', () => {
	const track = [0, 0, -1, 0, 0, 0, -20, ...straight, 4, 0.01, 30];
	const small = [0, 0, -1, 0, 3, 0, -20, ...straight, 1, 0.01, 30];
	const dull = [0, 1, -1, 0, 0, 0, -20, ...straight, 4, 0.01, 30];
	const high = [0, 0, -1, 0, 0, 2, -20, ...straight, 4, 0.01, 30];
	const underThePlayer = [0, 0, -1, 0, 0, 0, 0, ...straight, 4, 0.01, 3];
	const floors = polishedFloors(tableOf([small, track, dull, high, underThePlayer]));
	expect(floors.map((floor) => floor.toArray())).toHaveLength(2);
	expect(floors[0].y - floors[0].x).toBeGreaterThan(floors[1].y - floors[1].x);
});
