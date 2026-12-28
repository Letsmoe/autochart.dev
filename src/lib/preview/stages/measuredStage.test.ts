import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { IdleLights } from '../lights/idleLights';
import type { StageLights } from '../lights/stageLights';
import type { StageMotions } from '../lights/stageMotions';
import { stages } from './catalog';
import { createStage } from './createStage';
import { measuredStage } from './measuredStage';
import { isMeasured, loadStageTable, type StageNode, type StageTable } from './measuredTable';
import { shapeGeometry, type PlainShape } from './plainShapes';

/** Not part of the game's files, so there is nothing to measure. */
const withoutTable = ['PrismEnvironment', 'RockMixtape2Environment'];
const colors = {
	environmentLeft: '#ff0000',
	environmentRight: '#0000ff',
	environmentWhite: '#ffffff',
	boostLeft: '#ff0000',
	boostRight: '#0000ff',
	boostWhite: '#ffffff'
};
const straight = [0, 0, 0, 1];
const plainTube = [2, 0.1, 0, 1, 0, 1, 1, 1, 1];

function tableOf(nodes: StageNode[], more: Partial<StageTable> = {}): StageTable {
	return {
		environment: 'Test',
		air: { density: 0, offset: 0, floor: 0, height: 0 },
		sources: ['e2', 'g3/1'],
		rings: [],
		nodes,
		shapes: [['box']],
		looks: [],
		solids: [],
		tubes: nodes.map((_, node) => [node, 0, 0, 0, 0, ...straight, ...plainTube]),
		glows: [],
		directional: [],
		...more
	};
}

function lightsMoving(motions: Partial<StageMotions>): StageLights {
	const idle = new IdleLights(colors, true);
	const moved = Object.assign(Object.create(idle.motions) as StageMotions, motions);
	return Object.create(idle, { motions: { value: moved } }) as StageLights;
}

/** The middles of all tubes. */
function tubePlaces(table: StageTable, motions: Partial<StageMotions>): number[][] {
	const stage = measuredStage(table);
	stage.pose(lightsMoving(motions));
	stage.object.updateMatrixWorld(true);
	const tubes = stage.object.children.find(
		(child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh
	) as THREE.InstancedMesh;
	return table.tubes.map((_, index) => {
		const matrix = new THREE.Matrix4();
		tubes.getMatrixAt(index, matrix);
		return new THREE.Vector3()
			.setFromMatrixPosition(matrix)
			.toArray()
			.map((value) => Math.round(value * 1e4) / 1e4 + 0);
	});
}

function boundsOf(shape: PlainShape): THREE.Box3 {
	const geometry = shapeGeometry(shape);
	geometry.computeBoundingBox();
	return geometry.boundingBox as THREE.Box3;
}

describe('plain shapes', () => {
	it('keep the uneven corners of a turned shape', () => {
		const corners = [40, 50, 130, 140, 220, 230, 310, 320];
		const bounds = boundsOf(['lathe', [corners, true, [10, -1], [10, 1], [8, 1], [8, -1]]]);
		expect(bounds.max.x).toBeCloseTo(10 * Math.cos(THREE.MathUtils.degToRad(40)), 5);
		expect(bounds.max.y).toBe(1);
	});

	it('leave a turned band open, so that it does not become a disc', () => {
		const band = shapeGeometry(['lathe', [[0, 90, 180, 270], false, [5, -1], [5, 1]]]);
		const above = new THREE.Raycaster(new THREE.Vector3(1, 9, 1), new THREE.Vector3(0, -1, 0));
		const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
		expect(above.intersectObject(new THREE.Mesh(band, material))).toEqual([]);
	});

	it('fade clouds towards every side', () => {
		const column = (x: number): [number, number, number, number] => [x, 0, 0, 10];
		const { softness } = shapeGeometry(['cloud', [0, 1, 2].map(column)]).attributes;
		expect([...softness.array]).toEqual([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]);
	});

	it('narrow and shift the top of a taper', () => {
		const bounds = boundsOf(['taper', [0.5, 1, 1, 0]]);
		expect(bounds.min.x).toBeCloseTo(-0.5);
		expect(bounds.max.x).toBeCloseTo(1.25);
	});
});

describe('a measured stage', () => {
	it('moves a lamp of a group within its limits, and the spread on top', () => {
		const nodes: StageNode[] = [
			{
				path: 'Environment.[]Lamp',
				parent: -1,
				at: [1, 2, 3],
				motions: [{ kind: 'move', group: 3, element: 1, axis: 1, limits: [-4, 4], spread: [0, 2] }]
			}
		];
		expect(tubePlaces(tableOf(nodes), {})).toEqual([[1, 2, 3]]);
		const lampMove = () => ({ distance: 0.5, spread: 0 });
		expect(tubePlaces(tableOf(nodes), { lampMove })).toEqual([[1, 3, 3]]);
	});

	it('lets a group event take the place of a turn', () => {
		const nodes: StageNode[] = [
			{
				path: 'Environment.[]Arm',
				parent: -1,
				at: [0, 0, 0],
				turn: [0, 0, 1, 0],
				motions: [{ kind: 'turn', group: 3, element: 0, axis: 2 }]
			},
			{ path: 'Environment.[]Arm.[]Lamp', parent: 0, at: [2, 0, 0] }
		];
		expect(tubePlaces(tableOf(nodes), {})[1]).toEqual([-2, 0, 0]);
		expect(tubePlaces(tableOf(nodes), { lampTurn: () => 90 })[1]).toEqual([0, 2, 0]);
	});

	it('lets a part follow the place of another without its turn', () => {
		const nodes: StageNode[] = [
			{
				path: 'Environment.[]Arm',
				parent: -1,
				at: [0, 0, 0],
				motions: [{ kind: 'turn', group: 3, element: 0, axis: 2 }]
			},
			{ path: 'Environment.[]Arm.[]End', parent: 0, at: [2, 0, 0] },
			{ path: 'Environment.[]Cube', parent: -1, at: [9, 9, 9], follows: 1 }
		];
		expect(tubePlaces(tableOf(nodes), { lampTurn: () => 90 })[2]).toEqual([0, 2, 0]);
	});

	it('places rings by their number', () => {
		const ring = (number: number): StageNode => ({
			path: 'Environment.[]Ring(Clone)',
			parent: -1,
			at: [0, 1, -10 - 4 * number],
			ring: [0, number]
		});
		const rings = [{ path: 'Environment.[]Rings', step: 4, start: 0, startStep: 0 }];
		const table = tableOf([ring(0), ring(3)], { rings });
		expect(tubePlaces(table, { ringStep: () => 1 })).toEqual([
			[0, 1, -10],
			[0, 1, -13]
		]);
	});
});

describe('the tables of measures', () => {
	const measured = stages.filter(({ environmentName }) => isMeasured(environmentName));

	it('exist for every stage that is part of the game', () => {
		const missing = stages.filter((stage) => !measured.includes(stage));
		expect(missing.map(({ environmentName }) => environmentName)).toEqual(withoutTable);
	});

	it.each(measured)(
		'$displayName only names lamps that its groups have',
		async ({ environmentName, groups }) => {
			const { sources } = await loadStageTable(environmentName);
			const lampCounts = new Map(groups.map(({ id, lamps }) => [id, lamps]));
			const unknown = sources.filter((name) => {
				const [, group, lamp] = /^~?g(\d+)\/(\d+)$/.exec(name) || [];
				return group !== undefined && !(Number(lamp) < Number(lampCounts.get(Number(group))));
			});
			expect(unknown).toEqual([]);
		}
	);

	it.each(measured)('$displayName can be built', async ({ environmentName }) => {
		const stage = await createStage(environmentName);
		stage.pose(new IdleLights(colors, false));
		stage.object.updateMatrixWorld(true);
		const bounds = new THREE.Box3().setFromObject(stage.object);
		expect(Number.isFinite(bounds.min.x) && Number.isFinite(bounds.max.z)).toBe(true);
		stage.dispose();
	});
});

it("keeps Billie's track free of anything solid", async () => {
	const table = await loadStageTable('BillieEnvironment');
	const solidLooks = table.looks.flatMap(({ kind }, index) => {
		if (kind === 'cloud') return [];
		return [index];
	});
	const solids = table.solids.filter((row) => solidLooks.includes(row[1]));
	const stage = measuredStage({ ...table, solids, tubes: [], glows: [] });
	stage.object.updateMatrixWorld(true);
	const ahead = new THREE.Vector3(0, 0, -1);
	for (const x of [-1.2, 0, 1.2]) {
		const ray = new THREE.Raycaster(new THREE.Vector3(x, 1, 0), ahead, 0, 100);
		expect(ray.intersectObject(stage.object)).toEqual([]);
	}
	expect(solids.length).toBeLessThan(table.solids.length);
	stage.dispose();
});
