import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { ElementShow } from '#lib/elements/model.ts';
import { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { plainMoment, showOf } from '../../../../tests/support/elementMoments';
import { nameManyAlike, nameStagePart, StageParts } from './stageParts';

interface Stage {
	root: THREE.Group;
	track: THREE.Group;
	rings: THREE.Group[];
	pair: THREE.Group;
	laser: THREE.Group;
	lamp: THREE.Mesh;
}

function stageOfNames(): Stage {
	const [root, track, pair, laser] = Array.from({ length: 4 }, () => new THREE.Group());
	const rings = [new THREE.Group(), new THREE.Group()];
	const lamp = new THREE.Mesh(
		new THREE.BufferGeometry(),
		new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })
	);
	root.add(track, ...rings, pair);
	pair.add(laser);
	laser.add(lamp);
	pair.position.set(0, 1, -10);
	laser.position.set(3, 0, 0);
	nameStagePart(root, 'Environment');
	nameStagePart(track, 'Environment.[]TrackMirror');
	nameManyAlike(rings, 'Environment.[]BigTrackLaneRing(Clone)');
	nameStagePart(pair, 'Environment.[]RotatingLasersPair (1)');
	nameStagePart(laser, 'Environment.[]RotatingLasersPair (1).[]BaseR');
	return { root, track, rings, pair, laser, lamp };
}

/** The stage at a beat, and how many entries found nothing in it. */
function shaped(elements: object[], beat = 0, more: Partial<ElementShow> = {}) {
	const stage = stageOfNames();
	const things = elements.map((element, index) => ({
		id: `part-${index}`,
		kind: 'stageObject',
		...element
	}));
	const player = new ShowPlayer(showOf(things, more));
	const parts = new StageParts(stage.root, player.stage.copies);
	player.at(plainMoment(beat));
	parts.apply();
	stage.root.updateMatrixWorld(true);
	return { ...stage, parts, missing: parts.missing.length };
}

function worldPlace(object: THREE.Object3D): number[] {
	return object.getWorldPosition(new THREE.Vector3()).toArray().map(Math.round);
}

describe('parts of the stage', () => {
	it.each([
		['TrackMirror', 'end'],
		['TrackMirr', 'anywhere'],
		['BigMirrorEnvironment.[0]Environment.[*]TrackMirror', 'whole'],
		['Environment.[7]TrackMirror', 'end']
	])('are found by %s at the %s', (find, where) => {
		const { track, missing } = shaped([{ find, where, brightness: 0 }]);
		expect(track.visible).toBe(false);
		expect(missing).toBe(0);
	});

	it('are not found by less than their path', () => {
		const { track, missing } = shaped([{ find: 'TrackMirror', brightness: 0 }]);
		expect(track.visible).toBe(true);
		expect(missing).toBe(1);
	});

	it('are only meant all together if they are alike', () => {
		const all = shaped([{ find: 'TrackLaneRing(Clone)', where: 'end', brightness: 0 }]);
		expect(all.rings.map(({ visible }) => visible)).toEqual([false, false]);
		const one = { find: '[12]BigTrackLaneRing(Clone)', where: 'end', brightness: 0 };
		expect(shaped([one]).rings.map(({ visible }) => visible)).toEqual([true, true]);
	});

	it('go to a place in the world, also within another part', () => {
		const { pair, laser } = shaped([
			{ find: 'RotatingLasersPair (1)', where: 'end', position: [0, 5, -20] },
			{ find: 'BaseR', where: 'end', position: [1, 2, 3] }
		]);
		expect(worldPlace(pair)).toEqual([0, 5, -20]);
		expect(worldPlace(laser)).toEqual([1, 2, 3]);
	});

	it('are moved by groups', () => {
		const groups = [
			{ id: 'g', members: ['part-0'], position: [0, 0, -5] as [number, number, number] }
		];
		const { pair } = shaped([{ find: 'RotatingLasersPair (1)', where: 'end' }], 0, { groups });
		expect(worldPlace(pair)).toEqual([0, 1, -15]);
	});

	it('come back when the show wants it, and are as before without it', () => {
		const cues = [{ beat: 4, brightness: 0 }];
		const { track, parts } = shaped([{ find: 'TrackMirror', where: 'end', cues }], 5);
		expect(track.visible).toBe(false);
		parts.restore();
		expect(track.visible).toBe(true);
	});

	it('keep standing if only their lamps go out', () => {
		const { laser, lamp } = shaped([{ find: 'BaseR', where: 'end', relit: true, brightness: 0 }]);
		expect([laser.visible, lamp.visible]).toEqual([true, false]);
	});

	it('that the site does not have, and duplicates, are left over', () => {
		const { track, missing } = shaped([
			{ find: 'Waterfall', where: 'end', position: [0, 0, 0] },
			{ find: 'TrackMirror', where: 'end', duplicates: 2, position: [0, 9, 0] }
		]);
		expect(missing).toBe(3);
		expect(worldPlace(track)).toEqual([0, 0, 0]);
	});
});
