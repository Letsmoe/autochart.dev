import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { LightElement, Triple } from '#lib/elements/model.ts';
import { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { chosenBox, isSameBox } from './chosenBox';

const size = { width: 800, height: 400 };

/** At the middle of the stage, looking away from the player, with a view as high as it is far. */
function camera(): THREE.PerspectiveCamera {
	const upright = (2 * Math.atan(0.5) * 180) / Math.PI;
	return new THREE.PerspectiveCamera(upright, size.width / size.height, 0.05, 250);
}

function boxAround(places: Triple[], chosen: number[], scale: Triple = [1, 1, 1]) {
	const elements = places.map((position, index): LightElement => ({
		id: `box-${index}`,
		kind: 'box',
		position,
		scale
	}));
	const player = new ShowPlayer({ elements, groups: [], paths: {}, stage: [] });
	player.at({
		beat: 0,
		beatsPerMinute: 120,
		isCalm: false,
		turns: { ringAngle: () => 0, laserAngle: () => 0 },
		lights: {
			palette: new Float64Array(15).fill(1),
			driven: () => ({ rgb: [1, 1, 1], strength: 1 })
		}
	});
	return chosenBox(player, new Set(chosen.map((index) => `box-${index}`)), camera(), size);
}

describe('the box around the chosen elements', () => {
	it('is as large as they look', () => {
		// Its front side is 10 m away, where 10 m fill the height of the picture
		expect(boxAround([[0, 0, -10.5]], [0])).toEqual({ left: 380, top: 180, width: 40, height: 40 });
	});

	it('holds all of them and no others', () => {
		const places: Triple[] = [
			[-2, 0, -10.5],
			[2, 0, -10.5],
			[0, 4, -10.5]
		];
		expect(boxAround(places, [0, 1])).toEqual({ left: 300, top: 180, width: 200, height: 40 });
	});

	it('ends at the edge of the picture and at the camera', () => {
		expect(boxAround([[0, 0, 0]], [0], [1, 1, 100])).toEqual({
			left: 0,
			top: 0,
			width: 800,
			height: 400
		});
	});

	it('is missing if there is nothing to see', () => {
		expect(boxAround([[0, 0, -10]], [])).toBeUndefined();
		expect(boxAround([[0, 0, 10]], [0])).toBeUndefined();
		expect(boxAround([[50, 0, -10]], [0])).toBeUndefined();
	});

	it('is compared by its numbers', () => {
		const box = { left: 1, top: 2, width: 3, height: 4 };
		expect(isSameBox(box, { ...box })).toBe(true);
		expect(isSameBox(box, { ...box, top: 3 })).toBe(false);
		expect(isSameBox(box, undefined)).toBe(false);
		expect(isSameBox(undefined, undefined)).toBe(true);
	});
});
