/** The shapes people uploaded, as far as they have been loaded, in the form of the ready-made ones. */
import type { SaberMesh, SaberPart } from '#lib/sabers/model.ts';
import { isBuiltIn, type LightElement } from './model';
import { channelA, channelB, type Paint, type Shape, type ShapePart } from './shapeBuilder';
import { litArea, shapeOf, sidesOfBox } from './shapes';

/** A part that is no light by itself but painted, or has colours and pictures of its own. */
export interface Surface {
	part: ShapePart;
	uvs: number[];
	look: SaberPart;
}

/** `glow` holds what shines in the colours of the channels, and `body` all surfaces together. */
export interface UploadedShape extends Shape {
	surfaces: Surface[];
	/** PNG files. */
	textures: Uint8Array[];
	/** See `lightSize`. */
	lightSize: number;
}

const paints: Record<SaberPart['role'], Paint> = {
	own: channelA,
	lit: channelA,
	glow: channelA,
	other: channelB
};

function emptyPart(): ShapePart {
	return { positions: [], normals: [], paints: [], phases: [], indices: [] };
}

function heightsOf({ positions }: SaberMesh): { low: number; size: number } {
	let [low, high] = [Infinity, -Infinity];
	for (let index = 1; index < positions.length; index += 3) {
		low = Math.min(low, positions[index]);
		high = Math.max(high, positions[index]);
	}
	return { low, size: Math.max(high - low, 0.000001) };
}

/** Takes the triangles of some parts of a mesh over, with only those corners that they use. */
function surfaceOf(mesh: SaberMesh, parts: SaberPart[]): Pick<Surface, 'part' | 'uvs'> {
	const part = emptyPart();
	const uvs: number[] = [];
	const { low, size } = heightsOf(mesh);
	for (const { role, firstIndex, indexCount } of parts) {
		const taken = new Map<number, number>();
		for (const corner of mesh.indices.subarray(firstIndex, firstIndex + indexCount)) {
			let index = taken.get(corner);
			if (index === undefined) {
				index = part.phases.length;
				taken.set(corner, index);
				part.positions.push(...mesh.positions.subarray(corner * 3, corner * 3 + 3));
				part.normals.push(...mesh.normals.subarray(corner * 3, corner * 3 + 3));
				part.paints.push(...paints[role]);
				part.phases.push((mesh.positions[corner * 3 + 1] - low) / size);
				uvs.push(mesh.uvs[corner * 2], mesh.uvs[corner * 2 + 1]);
			}
			part.indices.push(index);
		}
	}
	return { part, uvs };
}

function linear(value: number): number {
	const share = value / 255;
	if (share <= 0.04045) {
		return share / 12.92;
	}
	return ((share + 0.055) / 1.055) ** 2.4;
}

/** How much light a square metre gives compared to one of a piece. */
function lightOf({ role, color, glow }: SaberPart): number {
	if (role !== 'own') {
		return 1;
	}
	const [red, green, blue] = color.map(linear);
	return glow * (0.2126 * red + 0.7152 * green + 0.0722 * blue);
}

export function uploadedShapeOf(mesh: SaberMesh): UploadedShape {
	const isLight = ({ role }: SaberPart) => role === 'glow' || role === 'other';
	const solid = mesh.parts.filter((part) => !isLight(part));
	const glow = surfaceOf(mesh, mesh.parts.filter(isLight)).part;
	const surfaces = solid.map((look) => ({ ...surfaceOf(mesh, [look]), look }));
	const surfaceLight = surfaces.map(({ part, look }) => litArea(part) * lightOf(look));
	const area = surfaceLight.reduce((sum, light) => sum + light, litArea(glow));
	return {
		glow,
		core: emptyPart(),
		body: surfaceOf(mesh, solid).part,
		surfaces,
		textures: mesh.textures,
		lightSize: area / sidesOfBox
	};
}

const loaded = new Map<string, UploadedShape>();

/** From now on, elements with this shape can be drawn, measured and picked. */
export function keepUploadedShape(id: string, mesh: SaberMesh): UploadedShape {
	const shape = uploadedShapeOf(mesh);
	loaded.set(id, shape);
	return shape;
}

export function forgetUploadedShape(id: string): void {
	loaded.delete(id);
}

export function uploadedShape({ shape = '' }: LightElement): UploadedShape | undefined {
	return loaded.get(shape);
}

/** Undefined for a part of the stage, and for an uploaded shape that is not there or not yet. */
export function shapeOfElement(element: LightElement): Shape | undefined {
	if (isBuiltIn(element.kind)) {
		return shapeOf(element.kind);
	}
	return uploadedShape(element);
}
