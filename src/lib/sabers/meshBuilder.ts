/** Joins shapes of three.js into a saber, sorted by what they look like. */
import type { BufferGeometry } from 'three';
import type { SaberMesh, SaberPart } from './model';

export type Look = Omit<SaberPart, 'firstIndex' | 'indexCount' | 'texture'>;

interface Pile {
	look: Look;
	geometries: BufferGeometry[];
}

/** One normal for each triangle, for cut stones and folded metal. */
export function faceted(geometry: BufferGeometry): BufferGeometry {
	const separate = geometry.toNonIndexed();
	separate.computeVertexNormals();
	return separate;
}

function indicesOf(geometry: BufferGeometry): number[] {
	const index = geometry.getIndex();
	if (index !== null) {
		return [...index.array];
	}
	return Array.from({ length: geometry.getAttribute('position').count }, (_, corner) => corner);
}

export class MeshBuilder {
	private readonly piles: Pile[] = [];

	add(look: Look, ...geometries: BufferGeometry[]): this {
		const pile = this.piles.find((other) => other.look === look);
		if (pile !== undefined) {
			pile.geometries.push(...geometries);
			return this;
		}
		this.piles.push({ look, geometries });
		return this;
	}

	build(): SaberMesh {
		const positions: number[] = [];
		const normals: number[] = [];
		const indices: number[] = [];
		const parts: SaberPart[] = [];
		for (const { look, geometries } of this.piles) {
			const firstIndex = indices.length;
			for (const geometry of geometries) {
				const firstVertex = positions.length / 3;
				indices.push(...indicesOf(geometry).map((corner) => firstVertex + corner));
				positions.push(...geometry.getAttribute('position').array);
				normals.push(...geometry.getAttribute('normal').array);
			}
			parts.push({
				...look,
				texture: undefined,
				firstIndex,
				indexCount: indices.length - firstIndex
			});
		}
		return {
			positions: new Float32Array(positions),
			normals: new Float32Array(normals),
			uvs: new Float32Array((positions.length / 3) * 2),
			indices: new Uint16Array(indices),
			parts,
			textures: []
		};
	}
}
