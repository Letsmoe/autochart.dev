import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ChosenOutlines, solid } from './chosenOutlines';

function note() {
	const block = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.4));
	block.name = solid;
	const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2));
	return { object: new THREE.Group().add(block, sign), block, sign };
}

describe('chosen outlines', () => {
	it('puts one rim of even width around solid parts only', () => {
		const { object, block, sign } = note();
		const outlines = new ChosenOutlines();
		outlines.mark(object, true);
		outlines.mark(object, true);
		expect(block.children).toHaveLength(1);
		expect(sign.children).toHaveLength(0);
		const { x, y } = block.children[0].scale;
		expect((x - 1) * 0.4).toBeCloseTo((y - 1) * 0.1);
	});

	it('takes the rim away again', () => {
		const { object, block } = note();
		const outlines = new ChosenOutlines();
		outlines.mark(object, false);
		outlines.mark(object, true);
		outlines.mark(object, false);
		expect(block.children).toHaveLength(0);
	});
});
