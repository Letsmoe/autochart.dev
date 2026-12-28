import * as THREE from 'three';
import { expect, test } from 'vitest';
import { frontLayer } from './look';
import { SaberModel } from './saberModel';

test('everything that adds light to the picture is drawn after the air', () => {
	const saber = new SaberModel('left');
	const glowing: THREE.Object3D[] = [];
	saber.object.traverse((part) => {
		const { material } = part as Partial<THREE.Mesh>;
		if (material instanceof THREE.Material && material.blending === THREE.AdditiveBlending) {
			glowing.push(part);
		}
	});

	expect(glowing).toHaveLength(1);
	expect(glowing[0].layers.isEnabled(frontLayer)).toBe(true);
	expect(glowing[0].layers.isEnabled(0)).toBe(false);
});
