/** The shapes of AutoChart's own sabers. In metres: the hand holds the origin, the tip is at 1. */
import * as THREE from 'three';
import { faceted, MeshBuilder, type Look } from './meshBuilder';
import type { SaberMesh } from './model';
import type { OwnSaberId } from './ownSabers';

const steel: Look = { role: 'own', color: [46, 51, 66], metalness: 0.85, roughness: 0.32, glow: 0 };
const glass: Look = { role: 'own', color: [14, 17, 30], metalness: 0.4, roughness: 0.12, glow: 0 };
const chrome: Look = {
	role: 'own',
	color: [176, 188, 214],
	metalness: 1,
	roughness: 0.18,
	glow: 0
};
const paint: Look = {
	role: 'lit',
	color: [255, 255, 255],
	metalness: 0.5,
	roughness: 0.3,
	glow: 0
};
const light: Look = { role: 'glow', color: [255, 255, 255], metalness: 0, roughness: 1, glow: 1 };
const otherLight: Look = { ...light, role: 'other' };

const around = Math.PI * 2;

/** Radii at heights, turned around the blade's line. */
function turnedShape(profile: [radius: number, height: number][], sides = 24) {
	return new THREE.LatheGeometry(
		profile.map(([radius, height]) => new THREE.Vector2(radius, height)),
		sides
	);
}

function rod(radius: number, from: number, to: number, sides = 16) {
	const shape = new THREE.CylinderGeometry(radius, radius, to - from, sides);
	return shape.translate(0, (from + to) / 2, 0);
}

function ring(radius: number, thickness: number, height: number, sides = 32) {
	return new THREE.TorusGeometry(radius, thickness, 8, sides)
		.rotateX(Math.PI / 2)
		.translate(0, height, 0);
}

function beam(radius: number, from: number, to: number) {
	const shape = new THREE.CapsuleGeometry(radius, to - from - 2 * radius, 6, 14);
	return shape.translate(0, (from + to) / 2, 0);
}

/** A double pyramid, wide in its lower half. */
function crystal(radius: number, from: number, to: number, sides = 6) {
	const waist = from + (to - from) * 0.22;
	return faceted(
		turnedShape(
			[
				[0, from],
				[radius, waist],
				[0, to]
			],
			sides
		)
	);
}

/** The same thing several times around the blade. */
function repeated(count: number, make: () => THREE.BufferGeometry): THREE.BufferGeometry[] {
	return Array.from({ length: count }, (_, index) => make().rotateY((index * around) / count));
}

function addGrip(builder: MeshBuilder): MeshBuilder {
	const shaft = turnedShape([
		[0, -0.2],
		[0.019, -0.2],
		[0.021, -0.19],
		[0.017, -0.17],
		[0.0165, -0.03],
		[0.022, -0.012],
		[0.022, 0],
		[0, 0]
	]);
	const grooves = [-0.145, -0.12, -0.095, -0.07, -0.045].map((height) =>
		ring(0.0168, 0.0022, height)
	);
	return builder.add(steel, shaft).add(glass, ...grooves);
}

function classic(): SaberMesh {
	return addGrip(new MeshBuilder())
		.add(light, beam(0.013, 0, 1), ring(0.0225, 0.003, 0.004), ring(0.0195, 0.0025, -0.18))
		.add(chrome, ring(0.0225, 0.0022, -0.006))
		.build();
}

function prism(): SaberMesh {
	const claw = () => {
		const curve = new THREE.CatmullRomCurve3([
			new THREE.Vector3(0.018, -0.01, 0),
			new THREE.Vector3(0.036, 0.03, 0),
			new THREE.Vector3(0.034, 0.09, 0),
			new THREE.Vector3(0.021, 0.15, 0)
		]);
		return new THREE.TubeGeometry(curve, 14, 0.0035, 6);
	};
	return addGrip(new MeshBuilder())
		.add(chrome, ...repeated(4, claw))
		.add(paint, crystal(0.023, 0.01, 1))
		.add(light, beam(0.0075, 0.02, 0.97), ...repeated(6, () => edgeOf(0.023, 0.01, 1)))
		.add(otherLight, crystal(0.012, -0.235, -0.19))
		.build();
}

/** A line of light on one edge of a `crystal`. */
function edgeOf(radius: number, from: number, to: number) {
	const waist = from + (to - from) * 0.22;
	const path = new THREE.CurvePath<THREE.Vector3>();
	const [start, corner, end] = [
		new THREE.Vector3(0, from, 0),
		new THREE.Vector3(0, waist, radius),
		new THREE.Vector3(0, to, 0)
	];
	path.add(new THREE.LineCurve3(start, corner));
	path.add(new THREE.LineCurve3(corner, end));
	return new THREE.TubeGeometry(path, 24, 0.0014, 5);
}

function twin(): SaberMesh {
	const side = () => {
		const curve = new THREE.CatmullRomCurve3(
			[
				new THREE.Vector3(0.012, 0, 0),
				new THREE.Vector3(0.024, 0.05, 0),
				new THREE.Vector3(0.022, 0.5, 0),
				new THREE.Vector3(0.018, 0.86, 0),
				new THREE.Vector3(0, 1, 0)
			],
			false,
			'centripetal'
		);
		return new THREE.TubeGeometry(curve, 48, 0.0065, 10);
	};
	const bridges = [0.14, 0.32, 0.5, 0.68].map((height) =>
		new THREE.BoxGeometry(0.044 - height * 0.012, 0.006, 0.008).translate(0, height, 0)
	);
	const fork = new THREE.BoxGeometry(0.062, 0.022, 0.022).translate(0, 0.006, 0);
	return addGrip(new MeshBuilder())
		.add(light, ...repeated(2, side))
		.add(chrome, ...bridges, faceted(fork))
		.add(otherLight, rod(0.0022, 0.02, 0.9, 8))
		.build();
}

function strand(turns: number, start: number, thickness: number) {
	const points = Array.from({ length: 90 }, (_, index) => {
		const share = index / 89;
		const angle = start + share * turns * around;
		const radius = 0.021 * Math.sin(Math.PI * Math.min(1, 0.12 + share * 0.88)) ** 0.5 + 0.001;
		return new THREE.Vector3(
			Math.cos(angle) * radius,
			0.01 + share * 0.97,
			Math.sin(angle) * radius
		);
	});
	return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 220, thickness, 7);
}

function helix(): SaberMesh {
	return addGrip(new MeshBuilder())
		.add(light, beam(0.0055, 0, 1), strand(7, 0, 0.0036))
		.add(otherLight, strand(7, Math.PI, 0.0036), ring(0.0195, 0.0025, -0.18))
		.add(chrome, ring(0.0225, 0.003, 0.004))
		.build();
}

/** Drawn with the edge along +x, which then points down for a hand that holds the blade forward. */
function edgeDown(shape: THREE.BufferGeometry) {
	return shape.rotateY(Math.PI / 2);
}

function katana(): SaberMesh {
	const flat = (points: [number, number][], depth: number) => {
		const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
		const extruded = new THREE.ExtrudeGeometry(shape, {
			depth,
			bevelEnabled: true,
			bevelSize: 0.0016,
			bevelThickness: 0.0022,
			bevelSegments: 1,
			steps: 1
		});
		return faceted(extruded.translate(0, 0, -depth / 2));
	};
	const back = flat(
		[
			[-0.016, 0.012],
			[0.007, 0.012],
			[0.007, 0.9],
			[-0.016, 0.96]
		],
		0.004
	);
	const edge = flat(
		[
			[0.01, 0.012],
			[0.017, 0.02],
			[0.0165, 0.915],
			[-0.0155, 0.998],
			[-0.0155, 0.972],
			[0.01, 0.905]
		],
		0.0025
	);
	const groove = new THREE.BoxGeometry(0.0025, 0.7, 0.0095).translate(-0.006, 0.42, 0);
	const guard = turnedShape(
		[
			[0, 0],
			[0.044, 0],
			[0.047, 0.005],
			[0.044, 0.01],
			[0, 0.01]
		],
		8
	);
	const wraps = [-0.165, -0.135, -0.105, -0.075, -0.045].flatMap((height) =>
		[-1, 1].map((side) =>
			faceted(
				new THREE.OctahedronGeometry(0.011)
					.scale(0.75, 1.1, 0.45)
					.translate(0, height, side * 0.0165)
			)
		)
	);
	return new MeshBuilder()
		.add(
			glass,
			edgeDown(back),
			turnedShape([
				[0, -0.21],
				[0.019, -0.21],
				[0.0175, -0.19],
				[0.0175, 0],
				[0, 0]
			])
		)
		.add(light, edgeDown(edge), ring(0.047, 0.0022, 0.005, 8))
		.add(steel, faceted(guard))
		.add(paint, ...wraps.map(edgeDown))
		.add(otherLight, edgeDown(groove))
		.build();
}

function shards(): SaberMesh {
	const builder = addGrip(new MeshBuilder());
	const count = 9;
	for (let index = 0; index < count; index++) {
		const share = index / count;
		const from = 0.03 + share * 0.97;
		const stone = crystal(0.027 - share * 0.013, from, from + 0.1, 5).rotateY(index * 0.9);
		builder.add(index % 3 === 1 ? otherLight : light, stone);
	}
	const prongs = repeated(3, () =>
		new THREE.ConeGeometry(0.006, 0.07, 5).rotateZ(-0.25).translate(0.024, 0.02, 0)
	);
	return builder
		.add(light, rod(0.0022, 0, 0.99, 8))
		.add(chrome, ...prongs)
		.build();
}

function halo(): SaberMesh {
	const heights = Array.from({ length: 9 }, (_, index) => 0.09 + index * 0.095);
	const rings = heights.map((height, index) => ring(0.034 - index * 0.0026, 0.0024, height));
	const spokes = heights.flatMap((height, index) =>
		repeated(3, () =>
			new THREE.BoxGeometry(0.034 - index * 0.0026, 0.0016, 0.0016).translate(
				0.017 - index * 0.0013,
				height,
				0
			)
		).map((spoke) => spoke.rotateY(index * 0.5))
	);
	const needle = turnedShape([
		[0, 0],
		[0.0085, 0.01],
		[0.0075, 0.8],
		[0, 1]
	]);
	return addGrip(new MeshBuilder())
		.add(light, needle, ...rings.filter((_, index) => index % 2 === 0))
		.add(otherLight, ...rings.filter((_, index) => index % 2 === 1))
		.add(chrome, ...spokes, ring(0.0225, 0.003, 0.004))
		.build();
}

const designs: Record<OwnSaberId, () => SaberMesh> = {
	classic,
	prism,
	twin,
	helix,
	katana,
	shards,
	halo
};

const built = new Map<OwnSaberId, SaberMesh>();

export function ownSaberMesh(id: OwnSaberId): SaberMesh {
	let mesh = built.get(id);
	if (mesh === undefined) {
		mesh = designs[id]();
		built.set(id, mesh);
	}
	return mesh;
}
