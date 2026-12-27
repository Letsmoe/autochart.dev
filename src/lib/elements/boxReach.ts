/** Tells whether placed shapes reach into a box. Made to run often: it works in place, without new lists. */
import type { Numbers } from './matrices';
import type { Triple } from './model';
import type { ShapePart } from './shapeBuilder';

/** A box with its sides along the axes. */
export interface Bounds {
	low: Triple;
	high: Triple;
}

/** More than a triangle can get by being cut at the six sides of a box. */
const mostCorners = 32;

export class BoxReach {
	/** Of the part that is looked at, where the matrix places them. */
	private corners = new Float64Array(0);
	/** What is left of a triangle, and where the next cut writes to. */
	private polygon = new Float64Array(mostCorners * 3);
	private cut = new Float64Array(mostCorners * 3);
	private cornerCount = 0;

	constructor(private readonly box: Bounds) {}

	/** Whether a shape with these bounds is too far away to reach the box. A quick look, before that at its corners. */
	isBeyond(bounds: Bounds, matrices: Numbers, at: number): boolean {
		for (let axis = 0; axis < 3; axis++) {
			if (this.isBeyondAlong(axis, bounds, matrices, at)) {
				return true;
			}
		}
		return false;
	}

	isReachedBy({ positions, indices }: ShapePart, matrices: Numbers, at: number): boolean {
		this.placeCorners(positions, matrices, at);
		for (let index = 0; index < indices.length; index += 3) {
			this.takeTriangle(indices, index);
			if (this.isTriangleNear() && this.isTriangleWithin()) {
				return true;
			}
		}
		return false;
	}

	private isBeyondAlong(
		axis: number,
		{ low, high }: Bounds,
		matrices: Numbers,
		at: number
	): boolean {
		let middle = matrices[at + 9 + axis];
		let reach = 0;
		for (let own = 0; own < 3; own++) {
			const share = matrices[at + own * 3 + axis];
			middle += (share * (low[own] + high[own])) / 2;
			reach += (Math.abs(share) * (high[own] - low[own])) / 2;
		}
		return middle - reach >= this.box.high[axis] || middle + reach <= this.box.low[axis];
	}

	private placeCorners(positions: number[], matrices: Numbers, at: number): void {
		if (this.corners.length < positions.length) {
			this.corners = new Float64Array(positions.length);
		}
		for (let index = 0; index < positions.length; index++) {
			const axis = index % 3;
			const first = index - axis;
			this.corners[index] =
				matrices[at + axis] * positions[first] +
				matrices[at + 3 + axis] * positions[first + 1] +
				matrices[at + 6 + axis] * positions[first + 2] +
				matrices[at + 9 + axis];
		}
	}

	private takeTriangle(indices: number[], from: number): void {
		for (let number = 0; number < 9; number++) {
			const axis = number % 3;
			const corner = indices[from + (number - axis) / 3];
			this.polygon[number] = this.corners[corner * 3 + axis];
		}
		this.cornerCount = 3;
	}

	private isTriangleNear(): boolean {
		const { polygon, box } = this;
		for (let axis = 0; axis < 3; axis++) {
			const [first, second, third] = [polygon[axis], polygon[axis + 3], polygon[axis + 6]];
			const isBeyond =
				Math.min(first, second, third) >= box.high[axis] ||
				Math.max(first, second, third) <= box.low[axis];
			if (isBeyond) {
				return false;
			}
		}
		return true;
	}

	/** Its corners may all be outside while its middle is not, so it is cut down to what is inside. */
	private isTriangleWithin(): boolean {
		for (let axis = 0; axis < 3 && this.cornerCount > 0; axis++) {
			this.cutAt(axis, this.box.high[axis], 1);
			this.cutAt(axis, this.box.low[axis], -1);
		}
		return this.cornerCount > 0;
	}

	/** Keeps the part of the polygon that is on the inner side of a limit. */
	private cutAt(axis: number, limit: number, direction: 1 | -1): void {
		const { polygon, cornerCount } = this;
		this.cornerCount = 0;
		for (let corner = 0; corner < cornerCount; corner++) {
			const here = corner * 3;
			const next = ((corner + 1) % cornerCount) * 3;
			const depth = (limit - polygon[here + axis]) * direction;
			const nextDepth = (limit - polygon[next + axis]) * direction;
			if (depth >= 0) {
				this.keep(here, here, 0);
			}
			if (depth * nextDepth < 0) {
				this.keep(here, next, depth / (depth - nextDepth));
			}
		}
		[this.polygon, this.cut] = [this.cut, this.polygon];
	}

	/** Keeps the point at this share of the way between two corners. */
	private keep(from: number, to: number, share: number): void {
		const { polygon, cut } = this;
		const target = this.cornerCount * 3;
		for (let axis = 0; axis < 3; axis++) {
			const start = polygon[from + axis];
			cut[target + axis] = start + (polygon[to + axis] - start) * share;
		}
		this.cornerCount++;
	}
}
