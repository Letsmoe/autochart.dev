/** The plain shapes that measured stages are put together from, each made from a few measures. */
import * as THREE from 'three';

type Corner = [number, number];
/** A height with the middle across and the half sides of the cross-section there. */
type Section = [number, number, number, number, number];

export type PlainShape =
	/** One metre each way. */
	| ['box']
	/** Size of the top as a share of the bottom's metre, and how far the top is shifted. */
	| ['taper', Quadruple]
	/** An outline seen from above, one metre high. */
	| ['prism', Corner[]]
	/**
	 * [degrees of every corner around y, closed to a ring, radius and height of every edge]. Its ends are open
	 * unless their radius is 0.
	 */
	| ['lathe', [number[], boolean, ...Corner[]]]
	/** [round, cross-sections from below to above] */
	| ['loft', [boolean, ...Section[]]]
	/** A square around x: [share cut off the corners, share open on both z sides, depth and half side of every edge] */
	| ['frame', [number, number, ...Corner[]]]
	/** An upright band that fades towards its rim: [x, z, lowest and highest y] from one end to the other */
	| ['cloud', Quadruple[]];

type Quadruple = [number, number, number, number];

const roundSides = 12;

/** Collects corners and faces. */
class ShapeBuilder {
	private readonly places: number[] = [];
	private readonly faces: number[] = [];

	corner(x: number, y: number, z: number): number {
		return this.places.push(x, y, z) / 3 - 1;
	}

	quad(first: number, second: number, third: number, fourth: number): void {
		this.faces.push(first, second, third, first, third, fourth);
	}

	triangle(first: number, second: number, third: number): void {
		this.faces.push(first, second, third);
	}

	/** Joins loops of equally many corners to a skin, each to the next. */
	skin(loops: number[][], isRing = false): void {
		let last = loops.length - 1;
		if (isRing) {
			last = loops.length;
		}
		for (let index = 0; index < last; index++) {
			this.band(loops[index], loops[(index + 1) % loops.length]);
		}
	}

	/** Joins two rows of equally many corners. */
	strip(first: number[], second: number[]): void {
		for (let index = 0; index + 1 < first.length; index++) {
			this.quad(first[index], first[index + 1], second[index + 1], second[index]);
		}
	}

	/** Closes a loop whose corners all see its middle. */
	cap(loop: number[]): void {
		for (let index = 1; index + 1 < loop.length; index++) {
			this.triangle(loop[0], loop[index], loop[index + 1]);
		}
	}

	build(): THREE.BufferGeometry {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
		geometry.setIndex(this.faces);
		return geometry;
	}

	private band(lower: number[], upper: number[]): void {
		lower.forEach((corner, index) => {
			const next = (index + 1) % lower.length;
			this.quad(corner, lower[next], upper[next], upper[index]);
		});
	}
}

function rectangle(
	builder: ShapeBuilder,
	y: number,
	[x, z]: Corner,
	[halfWidth, halfDepth]: Corner
): number[] {
	const signs = [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	];
	return signs.map(([across, along]) =>
		builder.corner(x + across * halfWidth, y, z + along * halfDepth)
	);
}

function box(): THREE.BufferGeometry {
	return taper([1, 1, 0, 0]);
}

function taper([width, depth, shiftX, shiftZ]: Quadruple): THREE.BufferGeometry {
	const builder = new ShapeBuilder();
	const bottom = rectangle(builder, -0.5, [0, 0], [0.5, 0.5]);
	const top = rectangle(builder, 0.5, [shiftX, shiftZ], [width / 2, depth / 2]);
	builder.skin([bottom, top]);
	builder.cap(bottom);
	builder.cap(top);
	return builder.build();
}

function prism(outline: Corner[]): THREE.BufferGeometry {
	const builder = new ShapeBuilder();
	const loops = [-0.5, 0.5].map((y) => outline.map(([x, z]) => builder.corner(x, y, z)));
	builder.skin(loops);
	const corners = outline.map(([x, z]) => new THREE.Vector2(x, z));
	for (const face of THREE.ShapeUtils.triangulateShape(corners, [])) {
		for (const loop of loops) {
			builder.triangle(loop[face[0]], loop[face[1]], loop[face[2]]);
		}
	}
	return builder.build();
}

function lathe([degrees, isClosed, ...profile]: [
	number[],
	boolean,
	...Corner[]
]): THREE.BufferGeometry {
	const builder = new ShapeBuilder();
	const angles = degrees.map(THREE.MathUtils.degToRad);
	const loops = profile.map(([radius, height]) =>
		angles.map((angle) =>
			builder.corner(radius * Math.cos(angle), height, radius * Math.sin(angle))
		)
	);
	builder.skin(loops, isClosed);
	return builder.build();
}

function loft([isRound, ...sections]: [boolean, ...Section[]]): THREE.BufferGeometry {
	const builder = new ShapeBuilder();
	const loops = sections.map(([height, x, z, halfWidth, halfDepth]) => {
		if (!isRound) {
			return rectangle(builder, height, [x, z], [halfWidth, halfDepth]);
		}
		return Array.from({ length: roundSides }, (_, side) => {
			const angle = (side / roundSides) * 2 * Math.PI;
			return builder.corner(
				x + halfWidth * Math.cos(angle),
				height,
				z + halfDepth * Math.sin(angle)
			);
		});
	});
	builder.skin(loops);
	builder.cap(loops[0]);
	builder.cap(loops[loops.length - 1]);
	return builder.build();
}

/** The way around the upper half of a square that is open in the middle of its z sides, for a half side of 1. */
function halfSquare(cut: number, open: number): Corner[] {
	return [
		[open, -1],
		[1 - cut, -1],
		[1, cut - 1],
		[1, 1 - cut],
		[1 - cut, 1],
		[open, 1]
	];
}

function frame([cut, open, ...profile]: [number, number, ...Corner[]]): THREE.BufferGeometry {
	const builder = new ShapeBuilder();
	for (const side of [-1, 1]) {
		const loops = halfSquare(cut, open).map(([up, along]) =>
			profile.map(([depth, half]) => builder.corner(depth, side * up * half, along * half))
		);
		builder.skin(loops);
		builder.cap(loops[0]);
		builder.cap(loops[loops.length - 1]);
	}
	return builder.build();
}

/** `softness` is 0 at the rim and 1 where the cloud is thickest. */
function cloud(columns: Quadruple[]): THREE.BufferGeometry {
	const builder = new ShapeBuilder();
	const softness: number[] = [];
	const loops = columns.map(([x, z, low, high], index) => {
		const isEnd = index === 0 || index === columns.length - 1;
		return [0, 0.35, 0.65, 1].map((share) => {
			const isRim = isEnd || share === 0 || share === 1;
			softness.push(Number(!isRim));
			return builder.corner(x, low + share * (high - low), z);
		});
	});
	for (let index = 1; index < loops.length; index++) {
		builder.strip(loops[index - 1], loops[index]);
	}
	const geometry = builder.build();
	geometry.setAttribute('softness', new THREE.Float32BufferAttribute(softness, 1));
	return geometry;
}

/** Faces are seen from both sides, so they need no order of their own. */
export function shapeGeometry(shape: PlainShape): THREE.BufferGeometry {
	switch (shape[0]) {
		case 'box':
			return box();
		case 'taper':
			return taper(shape[1]);
		case 'prism':
			return prism(shape[1]);
		case 'lathe':
			return lathe(shape[1]);
		case 'loft':
			return loft(shape[1]);
		case 'frame':
			return frame(shape[1]);
		case 'cloud':
			return cloud(shape[1]);
	}
}
