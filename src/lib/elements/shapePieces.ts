/** The ready-made shapes as pieces, for taking an element apart. */
import { rotationOf } from './matrices';
import type { PieceKind, ShapeKind, Triple } from './model';
import {
	added,
	blended,
	coreShare,
	cross,
	dot,
	normalized,
	stretched,
	subtracted,
	type Corner,
	type LineStyle,
	type Paint,
	type ShapeMaker
} from './shapeBuilder';
import { recipes } from './shapes';

/** What one end of a piece shines like, as in `ShapePart`. */
export interface PieceEnd {
	paint: Paint;
	phase: number;
}

export interface ShapePiece {
	kind: PieceKind;
	position: Triple;
	rotation: Triple;
	scale: Triple;
	/** See `Shape`. */
	part: 'glow' | 'core' | 'body';
	/** The lower and the upper one. */
	ends: [PieceEnd, PieceEnd];
}

interface Point extends PieceEnd {
	place: Triple;
}

type Light = Pick<ShapePiece, 'part' | 'ends'>;

/** Metres that a line may differ from a straight one, and shares that its light may differ. */
const straightWithin = 0.001;
const evenWithin = 0.01;
/** By how much two sides that count as equally long may differ. */
const sameLength = 0.005;

const unlitEnd: PieceEnd = { paint: [0, 0, 0], phase: 0 };
const unlit: Light = { part: 'body', ends: [unlitEnd, unlitEnd] };

function mean(places: Triple[]): Triple {
	return stretched(added(...places), 1 / places.length);
}

function distance(first: Triple, second: Triple): number {
	return Math.hypot(...subtracted(second, first));
}

function between(from: Point, to: Point, share: number): Point {
	return {
		place: blended(from.place, to.place, share),
		paint: blended(from.paint, to.paint, share),
		phase: from.phase + (to.phase - from.phase) * share
	};
}

function largestDifference(first: Triple, second: Triple): number {
	return Math.max(...first.map((value, index) => Math.abs(value - second[index])));
}

/** Any direction at a right angle to this one; to the right for one in the picture that goes up. */
function sideOf(direction: Triple): Triple {
	const side = cross(direction, [0, 0, 1]);
	if (Math.hypot(...side) < 0.001) {
		return [1, 0, 0];
	}
	return normalized(side);
}

/** Whether all points between two of them are where a single straight piece would have them. */
function isEven(points: Point[], from: number, to: number): boolean {
	const length = distance(points[from].place, points[to].place);
	return points.slice(from + 1, to).every((point) => {
		const share = distance(points[from].place, point.place) / length;
		const expected = between(points[from], points[to], share);
		return (
			distance(expected.place, point.place) < straightWithin &&
			largestDifference(expected.paint, point.paint) < evenWithin &&
			Math.abs(expected.phase - point.phase) < evenWithin
		);
	});
}

/** Records what a shape consists of. */
class PieceMaker implements ShapeMaker {
	readonly pieces: ShapePiece[] = [];

	/** `keepsSteps` leaves straight lines in short pieces, so that an effect can run along them. */
	constructor(private readonly keepsSteps: boolean) {}

	line(path: Triple[], { radius, closed = false, paint, phase, core }: LineStyle): this {
		const last = path.length - Number(!closed);
		const points = Array.from({ length: last + 1 }, (_, index): Point => {
			const share = index / last;
			return {
				place: path[index % path.length],
				paint: paint(share),
				phase: (phase || Number)(share)
			};
		});
		for (const [from, to] of this.runsOf(points)) {
			this.tube(from, to, radius, { part: 'glow', ends: [from, to] });
			if (core !== false) {
				this.tube(from, to, radius * coreShare, { part: 'core', ends: [from, to] });
			}
		}
		return this;
	}

	pipe(path: Triple[], radius: number, closed = false): this {
		const points = path.map((place): Point => ({ ...unlitEnd, place }));
		if (closed) {
			points.push(points[0]);
		}
		for (let index = 1; index < points.length; index++) {
			this.tube(points[index - 1], points[index], radius, unlit);
		}
		return this;
	}

	plate(places: Triple[], paints: Paint[], phase = 0.5): this {
		const corners = places.map((place, index): Point => ({ place, paint: paints[index], phase }));
		this.flat(corners, 'glow');
		return this;
	}

	solidPlate(places: Triple[]): this {
		this.flat(
			places.map((place) => ({ ...unlitEnd, place })),
			'body'
		);
		return this;
	}

	solidBox(position: Triple, scale: Triple): this {
		this.pieces.push({ kind: 'box', position, rotation: [0, 0, 0], scale, ...unlit });
		return this;
	}

	glowBox(position: Triple, scale: Triple, paints: [Paint, Paint], phases: [number, number]): this {
		const ends: Light['ends'] = [
			{ paint: paints[0], phase: phases[0] },
			{ paint: paints[1], phase: phases[1] }
		];
		this.pieces.push({ kind: 'box', position, rotation: [0, 0, 0], scale, part: 'glow', ends });
		return this;
	}

	/** One that begins in a point becomes a ball, every other one a stack of cylinders. */
	skin(rings: Corner[][]): this {
		const middles = rings.map((ring) => mean(ring.map(({ place }) => place)));
		const widths = rings.map((ring, index) => 2 * distance(middles[index], ring[0].place));
		const last = rings.length - 1;
		const lightOf = (from: number, to: number): Light => ({
			part: 'glow',
			ends: [rings[from][0], rings[to][0]]
		});
		if (widths[0] < straightWithin * 10) {
			const size = distance(middles[0], middles[last]);
			const position = mean([middles[0], middles[last]]);
			const scale: Triple = [size, size, size];
			this.pieces.push({
				kind: 'sphere',
				position,
				rotation: [0, 0, 0],
				scale,
				...lightOf(0, last)
			});
			return this;
		}
		for (let index = 1; index < rings.length; index++) {
			const [from, to] = [index - 1, index];
			const radius = (widths[from] + widths[to]) / 4;
			this.tube({ place: middles[from] }, { place: middles[to] }, radius, lightOf(from, to));
		}
		return this;
	}

	/** The longest stretches that are straight and even. */
	private runsOf(points: Point[]): [Point, Point][] {
		const runs: [Point, Point][] = [];
		let from = 0;
		for (let to = 1; to < points.length; to++) {
			const isLast = to === points.length - 1;
			if (isLast || this.keepsSteps || !isEven(points, from, to + 1)) {
				runs.push([points[from], points[to]]);
				from = to;
			}
		}
		return runs;
	}

	private tube(
		{ place: from }: { place: Triple },
		{ place: to }: { place: Triple },
		radius: number,
		light: Light
	): void {
		const up = normalized(subtracted(to, from));
		const right = sideOf(up);
		this.pieces.push({
			kind: 'cylinder',
			position: mean([from, to]),
			rotation: rotationOf(right, up, cross(right, up)),
			scale: [2 * radius, distance(from, to), 2 * radius],
			...light
		});
	}

	private flat(corners: Point[], part: Light['part']): void {
		if (corners.length === 4 && this.rectangle(corners, part)) {
			return;
		}
		let [first, ...others] = corners;
		if (corners.length > 4) {
			first = this.middleOf(corners);
			others = [...corners, corners[0]];
		}
		for (let index = 1; index < others.length; index++) {
			this.triangle([first, others[index - 1], others[index]], part);
		}
	}

	private middleOf(corners: Point[]): Point {
		return {
			place: mean(corners.map(({ place }) => place)),
			paint: mean(corners.map(({ paint }) => paint)),
			phase: corners[0].phase
		};
	}

	/** Returns whether the corners are those of one. */
	private rectangle([first, second, third, fourth]: Point[], part: Light['part']): boolean {
		const right = subtracted(second.place, first.place);
		const up = subtracted(fourth.place, first.place);
		const opposite = added(second.place, up);
		const isSquare = Math.abs(dot(right, up)) < straightWithin;
		if (!isSquare || distance(opposite, third.place) > straightWithin) {
			return false;
		}
		const isAcross =
			largestDifference(first.paint, second.paint) > largestDifference(first.paint, fourth.paint);
		if (isAcross) {
			this.upright([fourth, first], [third, second], 'plate', part);
			return true;
		}
		this.upright([first, second], [fourth, third], 'plate', part);
		return true;
	}

	/** Triangles with two equal sides are pieces, and every other one can be cut into four of those. */
	private triangle(corners: [Point, Point, Point], part: Light['part']): void {
		for (let index = 0; index < 3; index++) {
			const [tip, left, right] = [0, 1, 2].map((step) => corners[(index + step) % 3]);
			const [toLeft, toRight] = [distance(tip.place, left.place), distance(tip.place, right.place)];
			if (Math.abs(toLeft - toRight) < sameLength * toLeft) {
				this.upright([left, right], [tip, tip], 'triangle', part);
				return;
			}
		}
		this.cut(corners, part);
	}

	private cut(corners: [Point, Point, Point], part: Light['part']): void {
		const lengthAcross = (index: number) =>
			distance(corners[(index + 1) % 3].place, corners[(index + 2) % 3].place);
		const tallest = [0, 1, 2].toSorted((one, other) => lengthAcross(other) - lengthAcross(one))[0];
		const [tip, left, right] = [0, 1, 2].map((step) => corners[(tallest + step) % 3]);
		const base = subtracted(right.place, left.place);
		const share = dot(subtracted(tip.place, left.place), base) / dot(base, base);
		const foot = between(left, right, share);
		for (const end of [left, right]) {
			const middle = between(tip, end, 0.5);
			this.upright([foot, tip], [middle, middle], 'triangle', part);
			this.upright([end, foot], [middle, middle], 'triangle', part);
		}
	}

	/** A flat piece from its lower edge to its upper one, or to its tip. */
	private upright(
		[left, right]: [Point, Point],
		[upperLeft, upperRight]: [Point, Point],
		kind: PieceKind,
		part: Light['part']
	): void {
		const low = between(left, right, 0.5);
		const high = between(upperLeft, upperRight, 0.5);
		const height = distance(low.place, high.place);
		const width = distance(left.place, right.place);
		const [across, up] = [
			normalized(subtracted(right.place, left.place)),
			normalized(subtracted(high.place, low.place))
		];
		this.pieces.push({
			kind,
			position: mean([low.place, high.place]),
			rotation: rotationOf(across, up, cross(across, up)),
			scale: [width, height, 1],
			part,
			ends: [low, high]
		});
	}
}

export function piecesOf(kind: ShapeKind, keepsSteps: boolean): ShapePiece[] {
	const maker = new PieceMaker(keepsSteps);
	recipes[kind](maker);
	return maker.pieces;
}
