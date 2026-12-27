import { afterEach, describe, expect, it } from 'vitest';
import { createGlb } from '../../../tests/support/saberFixture';
import { readSaber, writeSaber } from '#lib/sabers/format.ts';
import { readGlb } from '#lib/sabers/glb/readGlb.ts';
import { emptyShow, type ElementShow } from './model';
import { boundsOfShape, idsInLane } from './playLane';
import { forgetUploadedShape, keepUploadedShape, uploadedShapeOf } from './uploadedShapes';

/** A thin column of 1 m that shines, with a dark foot below it that has a picture. */
function column(change?: (json: Record<string, unknown>) => void) {
	const mesh = readGlb(createGlb({ material: 'ShapeGlow', change }), 'shape');
	return readSaber(writeSaber(mesh, 'shape'), 'shape');
}

function showWith(x: number): ElementShow {
	const element = { id: 'column', kind: 'uploaded', shape: 'abc', position: [x, 1, -10] } as const;
	return { ...emptyShow, elements: [{ ...element, position: [x, 1, -10] }] };
}

afterEach(() => forgetUploadedShape('abc'));

describe('an uploaded shape', () => {
	it('keeps its light apart from its surfaces', () => {
		const { glow, body, core, surfaces, textures } = uploadedShapeOf(column());
		expect(glow.indices).toHaveLength(24);
		expect(body.indices).toHaveLength(24);
		expect(core.indices).toHaveLength(0);
		expect(glow.paints.slice(0, 3)).toEqual([1, 0, 0]);
		expect(surfaces).toHaveLength(1);
		expect(surfaces[0].look).toMatchObject({ role: 'own', texture: 0 });
		expect(surfaces[0].uvs).toHaveLength((surfaces[0].part.positions.length / 3) * 2);
		expect(textures).toHaveLength(1);
	});

	it('shines in the second colour where its material says so', () => {
		const mesh = readGlb(createGlb({ material: 'OtherColor' }), 'shape');
		expect(uploadedShapeOf(mesh).glow.paints.slice(0, 3)).toEqual([0, 1, 0]);
	});

	it('is run through by effects from its lowest to its highest point', () => {
		const { glow, body } = uploadedShapeOf(column());
		expect(Math.min(...body.phases)).toBeCloseTo(0);
		expect(Math.min(...glow.phases)).toBeCloseTo(0.2 / 1.2);
		expect(Math.max(...glow.phases)).toBeCloseTo(1);
	});

	it('counts for the flash limit by the area of its light', () => {
		// Four sides of 2 cm times 1 m, compared with the six sides of a box
		expect(uploadedShapeOf(column()).lightSize).toBeCloseTo(0.08 / 6);
	});

	it('counts the light of its own colours too', () => {
		const shining = column((json) => {
			const [, leather] = json.materials as Record<string, unknown>[];
			leather.emissiveFactor = [1, 1, 1];
		});
		expect(uploadedShapeOf(shining).lightSize).toBeGreaterThan(0.08 / 6);
	});

	it('is measured with all of its parts', () => {
		const { low, high } = boundsOfShape(uploadedShapeOf(column()));
		expect(low[1]).toBeCloseTo(-0.2);
		expect(high[1]).toBeCloseTo(1);
	});

	it('is found where notes travel once it is loaded', () => {
		expect(idsInLane(showWith(0))).toEqual(new Set());
		keepUploadedShape('abc', column());
		expect(idsInLane(showWith(0))).toEqual(new Set(['column']));
		expect(idsInLane(showWith(5))).toEqual(new Set());
	});
});
