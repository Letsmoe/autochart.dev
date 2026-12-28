/** The shapes of notes, chain links and bombs, put together from a few measures. */
import * as THREE from 'three';

/** Half sides. */
export interface BlockSize {
	x: number;
	y: number;
	z: number;
}

/** One loop around the block: how far it lies inside of the outline and behind the front, as shares of the bevel. */
interface Loop {
	inset: number;
	depth: number;
}

/** From the sides over a round edge to the front, whose finer shape is up to its material. */
const frontLoops: Loop[] = [
	{ inset: 0, depth: 1.4 },
	{ inset: 0.1, depth: 0.8 },
	{ inset: 0.35, depth: 0.42 },
	{ inset: 0.75, depth: 0.16 },
	{ inset: 1.25, depth: 0.03 },
	{ inset: 1.7, depth: 0 }
];
const backLoops: Loop[] = [
	{ inset: 0.75, depth: 0 },
	{ inset: 0.24, depth: 0.25 },
	{ inset: 0, depth: 0.8 }
];
const stepsPerCorner = 5;

/** Corners of a rounded rectangle, with one in the middle of every side so that a cut can close it. */
function outline(halfWidth: number, halfHeight: number, radius: number): [number, number][] {
	const points: [number, number][] = [];
	const signs = [
		[1, 1],
		[-1, 1],
		[-1, -1],
		[1, -1]
	];
	signs.forEach(([signX, signY], corner) => {
		for (let step = 0; step <= stepsPerCorner; step++) {
			const angle = ((corner + step / stepsPerCorner) * Math.PI) / 2;
			points.push([
				signX * (halfWidth - radius) + Math.cos(angle) * radius,
				signY * (halfHeight - radius) + Math.sin(angle) * radius
			]);
		}
		points.push(
			[
				[0, signY * halfHeight],
				[signX * halfWidth, 0]
			][corner % 2] as [number, number]
		);
	});
	return points;
}

class LoftBuilder {
	private readonly places: number[] = [];
	private readonly faces: number[] = [];
	private latest = -1;
	private count = 0;

	loop(points: [number, number][], z: number): void {
		const first = this.places.length / 3;
		points.forEach(([x, y]) => this.places.push(x, y, z));
		this.count = points.length;
		if (this.latest >= 0) {
			this.join(this.latest, first);
		}
		this.latest = first;
	}

	/** Closes the last loop towards its middle. */
	close(z: number): void {
		const middle = this.places.push(0, 0, z) / 3 - 1;
		for (let index = 0; index < this.count; index++) {
			this.faces.push(this.latest + index, this.latest + ((index + 1) % this.count), middle);
		}
	}

	build(): THREE.BufferGeometry {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
		geometry.setIndex(this.faces);
		geometry.computeVertexNormals();
		return geometry;
	}

	private join(before: number, after: number): void {
		for (let index = 0; index < this.count; index++) {
			const next = (index + 1) % this.count;
			this.faces.push(before + index, before + next, after + next);
			this.faces.push(before + index, after + next, after + index);
		}
	}
}

/** A block with round edges; `bevel` is their width. */
export function blockGeometry({ x, y, z }: BlockSize, bevel: number): THREE.BufferGeometry {
	const builder = new LoftBuilder();
	const loopAt = (inset: number, height: number) => {
		const radius = Math.max(bevel * 0.35, bevel * 1.85 - inset);
		builder.loop(outline(x - inset, y - inset, Math.min(radius, y - inset)), height);
	};
	backLoops.forEach(({ inset, depth }) => loopAt(inset * bevel, depth * bevel - z));
	frontLoops.forEach(({ inset, depth }) => loopAt(inset * bevel, z - depth * bevel));
	builder.close(z);
	return builder.build();
}

const bombRadius = 0.18;
const spikeLength = 0.075;
const spikeRadius = 0.02;

/** The twelve corners a ball is made from have no spikes. */
function isFirstCorner(corner: THREE.Vector3): boolean {
	const parts = corner.toArray().map((part) => Math.abs(part) / bombRadius);
	const [least, , most] = parts.sort((first, second) => first - second);
	return least < 0.01 && most < 0.9;
}

/** A faceted ball with thin spikes on its corners. */
export function bombGeometry(): THREE.BufferGeometry {
	const ball = new THREE.IcosahedronGeometry(bombRadius, 1);
	const places = [...ball.getAttribute('position').array];
	const corners = new Map<string, THREE.Vector3>();
	for (let index = 0; index < places.length; index += 3) {
		const corner = new THREE.Vector3(places[index], places[index + 1], places[index + 2]);
		const key = corner
			.toArray()
			.map((part) => part.toFixed(3))
			.join();
		corners.set(key, corner);
	}
	ball.dispose();
	const spiked = [...corners.values()].filter((corner) => !isFirstCorner(corner));
	places.push(...spiked.flatMap(spike));
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
	geometry.computeVertexNormals();
	return geometry;
}

/** The triangles of a pointed spike with three sides, standing on the ball. */
function spike(corner: THREE.Vector3): number[] {
	const out = corner.clone().normalize();
	const side = new THREE.Vector3(out.y, out.z, -out.x).cross(out).normalize();
	const foot = corner.clone().multiplyScalar(0.96);
	const tip = foot.clone().addScaledVector(out, spikeLength);
	const feet = [0, 1, 2].map((index) => {
		const aside = side.clone().applyAxisAngle(out, (index * Math.PI * 2) / 3);
		return foot.clone().addScaledVector(aside, spikeRadius);
	});
	return feet.flatMap((from, index) => [
		...from.toArray(),
		...feet[(index + 1) % 3].toArray(),
		...tip.toArray()
	]);
}
