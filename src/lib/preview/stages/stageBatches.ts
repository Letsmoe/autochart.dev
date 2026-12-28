/** Draws the many parts of a measured stage in few steps: parts that look alike share a mesh, each with its place. */
import * as THREE from 'three';
import type { StageLook, StageTable, StageWater } from './measuredTable';
import { shapeGeometry } from './plainShapes';
import {
	cloudMaterial,
	lightMaterial,
	mirrored,
	pictureMaterial,
	shineMaterial,
	solidMaterial,
	tubeMaterial,
	waterMaterial,
	type airUniforms,
	type DirectionalUniforms
} from './stageShaders';

/** One part, placed within its node. */
export interface PlacedPart {
	node: number;
	isLamp: boolean;
	/** Follows the song. */
	isBar: boolean;
	matrix: THREE.Matrix4;
	place(world: THREE.Matrix4, isVisible: boolean): void;
}

/** A part whose colour is a light's, times a strength. */
export interface PaintedPart {
	source: number;
	strength: number;
	paint: (color: THREE.Color) => void;
}

export interface StageBatches {
	objects: THREE.Object3D[];
	placed: PlacedPart[];
	painted: PaintedPart[];
	dispose(): void;
}

type Air = ReturnType<typeof airUniforms>;

/** Of the lamps' colours, so that they bloom. */
const lampStrength = 1.6;
const roundPictures = ['Circle', 'RainbowCircle', 'Moon', 'Sun', 'GuitarDot'];
/** The parts of a row before and after its place and turn. */
const placeLength = 7;
const nowhere = new THREE.Matrix4().makeScale(0, 0, 0);

function matrixOf(place: number[], size: THREE.Vector3): THREE.Matrix4 {
	const [x, y, z, turnX, turnY, turnZ, turnW] = place;
	return new THREE.Matrix4().compose(
		new THREE.Vector3(x, y, z),
		new THREE.Quaternion(turnX, turnY, turnZ, turnW).normalize(),
		size
	);
}

/** The places of batched parts are those in the world, so nothing above them may move them again. */
function heldStill<Mesh extends THREE.Mesh>(mesh: Mesh): Mesh {
	mesh.matrixWorldAutoUpdate = false;
	mesh.frustumCulled = false;
	return mesh;
}

interface SolidRow {
	node: number;
	source: number;
	shape: number;
	matrix: THREE.Matrix4;
	strength: number;
}

function solidRow([node, , source, shape, ...rest]: number[]): SolidRow {
	const [width, height, depth, share] = rest.slice(placeLength);
	let strength = 1;
	if (share !== undefined) {
		strength = share;
	}
	const size = new THREE.Vector3(width, height, depth);
	return { node, source, shape, matrix: matrixOf(rest, size), strength };
}

class SolidBatch {
	readonly mesh: THREE.BatchedMesh;
	readonly placed: PlacedPart[];
	readonly painted: PaintedPart[];

	constructor(
		rows: SolidRow[],
		geometries: Map<number, THREE.BufferGeometry>,
		material: THREE.Material,
		kind: StageLook['kind']
	) {
		const shapes = [...new Set(rows.map(({ shape }) => shape))];
		const used = shapes.map((shape) => geometries.get(shape) as THREE.BufferGeometry);
		const corners = used.reduce((sum, { attributes }) => sum + attributes.position.count, 0);
		const indices = used.reduce(
			(sum, { index }) => sum + (index as THREE.BufferAttribute).count,
			0
		);
		const mesh = heldStill(new THREE.BatchedMesh(rows.length, corners, indices, material));
		mesh.sortObjects = false;
		const numbers = new Map(shapes.map((shape, index) => [shape, mesh.addGeometry(used[index])]));
		const instances = rows.map(({ shape }) => mesh.addInstance(numbers.get(shape) as number));
		this.mesh = mesh;
		this.placed = rows.map(({ node, matrix }, index) => ({
			node,
			isLamp: kind === 'glow',
			isBar: kind === 'bars',
			matrix,
			place: (world, isVisible) => {
				mesh.setMatrixAt(instances[index], world);
				mesh.setVisibleAt(instances[index], isVisible);
			}
		}));
		this.painted = rows.flatMap(({ source, strength }, index) => {
			if (source < 0) {
				return [];
			}
			const paint = (color: THREE.Color) => mesh.setColorAt(instances[index], color);
			return [{ source, strength, paint }];
		});
		if (this.painted.length > 0) {
			instances.forEach((instance) => mesh.setColorAt(instance, new THREE.Color(0)));
		}
	}
}

function lookMaterial(look: StageLook, air: Air, lamps: DirectionalUniforms): THREE.Material {
	if (look.kind === 'glow') {
		return lightMaterial(air);
	}
	if (look.kind === 'cloud') {
		return cloudMaterial(look, air, lamps);
	}
	if (look.kind === 'water') {
		return waterMaterial(look, air, lamps);
	}
	return solidMaterial(look, air, lamps);
}

function solidBatches(
	{ solids, looks, shapes }: StageTable,
	air: Air,
	lamps: DirectionalUniforms
): SolidBatch[] {
	const geometries = new Map(shapes.map((shape, index) => [index, shapeGeometry(shape)]));
	const batches = looks.flatMap((look, number) => {
		const rows = solids.filter((row) => row[1] === number).map(solidRow);
		if (rows.length === 0) {
			return [];
		}
		const material = lookMaterial(look, air, lamps);
		return [new SolidBatch(rows, geometries, material, look.kind)];
	});
	geometries.forEach((geometry) => geometry.dispose());
	return batches;
}

/** Copies of one shape with numbers of their own. */
class LampBatch {
	readonly mesh: THREE.InstancedMesh;
	private readonly colors: THREE.InstancedBufferAttribute;

	constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
		this.mesh = heldStill(new THREE.InstancedMesh(geometry, material, count));
		this.colors = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
		this.mesh.instanceColor = this.colors;
	}

	numbers(name: string, rows: number[][]): void {
		const attribute = new THREE.InstancedBufferAttribute(
			new Float32Array(rows.flat()),
			rows[0].length
		);
		this.mesh.geometry.setAttribute(name, attribute);
	}

	/** Shows the same copies in another material as well. */
	twin(material: THREE.Material): THREE.InstancedMesh {
		const { geometry, count, instanceMatrix } = this.mesh;
		const twin = heldStill(new THREE.InstancedMesh(geometry, material, count));
		twin.instanceMatrix = instanceMatrix;
		twin.instanceColor = this.colors;
		return twin;
	}

	placedAs(index: number, node: number, matrix: THREE.Matrix4): PlacedPart {
		return {
			node,
			isLamp: true,
			isBar: false,
			matrix,
			place: (world, isVisible) => {
				this.mesh.setMatrixAt(index, world);
				if (!isVisible) {
					this.mesh.setMatrixAt(index, nowhere);
				}
				this.mesh.instanceMatrix.needsUpdate = true;
				this.mesh.boundingSphere = null;
			}
		};
	}

	paintedAs(index: number, source: number, strength: number): PaintedPart {
		return {
			source,
			strength,
			paint: (color) => {
				this.colors.setXYZ(index, color.r, color.g, color.b);
				this.colors.needsUpdate = true;
			}
		};
	}
}

export interface TubeRow {
	node: number;
	source: number;
	place: number[];
	length: number;
	/** Undefined for tubes that only show in the air. */
	width: number;
	isSeen: boolean;
	glowWidth: number;
	strength: number;
	/** In the air. */
	haze: number;
	/** Strength at the start and end, width at the start and end. */
	ends: number[];
}

export function tubeRow([node, source, ...rest]: number[]): TubeRow {
	const [length, width, glowWidth, strength, haze, ...given] = rest.slice(placeLength);
	let ends = [1, 1, 1, 1];
	if (given.length > 0) {
		ends = given;
	}
	return {
		node,
		source,
		place: rest.slice(0, placeLength),
		length,
		width: Math.abs(width),
		isSeen: width > 0,
		glowWidth,
		strength,
		haze,
		ends
	};
}

interface LampParts {
	objects: THREE.Object3D[];
	placed: PlacedPart[];
	painted: PaintedPart[];
}

const noLamps: LampParts = { objects: [], placed: [], painted: [] };

function tubes(rows: TubeRow[], air: Air, water: StageWater | undefined): LampParts {
	if (rows.length === 0) {
		return noLamps;
	}
	const batch = new LampBatch(shapeGeometry(['box']), tubeMaterial(air, false), rows.length);
	batch.numbers(
		'ends',
		rows.map(({ ends }) => ends)
	);
	batch.numbers(
		'shares',
		rows.map(({ haze, isSeen }) => [haze, Number(isSeen)])
	);
	const objects = [batch.mesh, batch.twin(tubeMaterial(air, true))];
	if (water !== undefined) {
		objects.push(batch.twin(mirrored(tubeMaterial(air, false), water)));
	}
	return {
		objects,
		placed: rows.map(({ node, place, width, length }, index) => {
			const size = new THREE.Vector3(width, length, width);
			return batch.placedAs(index, node, matrixOf(place, size));
		}),
		painted: rows.map(({ source, strength }, index) =>
			batch.paintedAs(index, source, strength * lampStrength)
		)
	};
}

function shines(rows: TubeRow[], air: Air, { water, softSources = [] }: StageTable): LampParts {
	if (rows.length === 0) {
		return noLamps;
	}
	const batch = new LampBatch(new THREE.PlaneGeometry(1, 1), shineMaterial(air), rows.length);
	batch.numbers(
		'ends',
		rows.map(({ ends }) => ends)
	);
	batch.numbers(
		'shine',
		rows.map(({ source, glowWidth, isSeen }) => [
			glowWidth,
			Number(!isSeen && !softSources.includes(source))
		])
	);
	const objects = [batch.mesh];
	if (water !== undefined) {
		objects.push(batch.twin(mirrored(shineMaterial(air), water)));
	}
	return {
		objects,
		placed: rows.map(({ node, place, length }, index) =>
			batch.placedAs(index, node, matrixOf(place, new THREE.Vector3(1, length, 1)))
		),
		painted: rows.map(({ source, strength }, index) =>
			batch.paintedAs(index, source, strength * lampStrength)
		)
	};
}

function pictures({ glows }: StageTable, air: Air): LampParts {
	if (glows.length === 0) {
		return noLamps;
	}
	const batch = new LampBatch(new THREE.PlaneGeometry(1, 1), pictureMaterial(air), glows.length);
	batch.numbers(
		'outline',
		glows.map(([, , name, ...rest]) => [
			Number(roundPictures.includes(name)),
			Number(name === 'Glow'),
			Number(rest[placeLength + 3] === 1)
		])
	);
	const parts: LampParts = { objects: [batch.mesh], placed: [], painted: [] };
	glows.forEach(([node, source, , ...rest], index) => {
		const [width, height, strength] = rest.slice(placeLength);
		const size = new THREE.Vector3(width, height, 1);
		parts.placed.push(batch.placedAs(index, node, matrixOf(rest, size)));
		parts.painted.push(batch.paintedAs(index, source, strength));
	});
	return parts;
}

export function stageBatches(
	table: StageTable,
	air: Air,
	lamps: DirectionalUniforms
): StageBatches {
	const solids = solidBatches(table, air, lamps);
	const rows = table.tubes.map(tubeRow);
	const shining = [
		tubes(
			rows.filter(({ width }) => width > 0),
			air,
			table.water
		),
		shines(
			rows.filter(({ glowWidth }) => glowWidth > 0),
			air,
			table
		),
		pictures(table, air)
	];
	const objects = [...solids.map(({ mesh }) => mesh), ...shining.flatMap((part) => part.objects)];
	return {
		objects,
		placed: [...solids, ...shining].flatMap((part) => part.placed),
		painted: [...solids, ...shining].flatMap((part) => part.painted),
		dispose: () => {
			solids.forEach(({ mesh }) => mesh.dispose());
		}
	};
}
