/**
 * The simplest things a show is made of, each a metre large. The first channel lights their lower end and the
 * second one their upper end, or the near and the far one of a floor.
 */
import type { PieceKind, Triple } from './model';
import type { Shape, ShapePart } from './shapeBuilder';

const fullTurn = 2 * Math.PI;
const half = 0.5;
/** Of an arc and a corner. */
const bandWidth = 0.04;

interface Corner {
	place: Triple;
	normal: Triple;
	/** From 0 at the end the first channel lights to 1. */
	share: number;
}

function emptyPart(): ShapePart {
	return { positions: [], normals: [], paints: [], phases: [], indices: [] };
}

function upwards([, y]: Triple): number {
	return y + half;
}

function away([, , z]: Triple): number {
	return half - z;
}

class PieceBuilder {
	readonly part = emptyPart();

	/** Corners in the order around a flat face. */
	face(corners: Corner[]): this {
		const first = this.part.phases.length;
		corners.forEach((corner) => this.corner(corner));
		for (let index = 2; index < corners.length; index++) {
			this.part.indices.push(first, first + index - 1, first + index);
		}
		return this;
	}

	flat(places: Triple[], normal: Triple, shareOf: (place: Triple) => number): this {
		return this.face(places.map((place) => ({ place, normal, share: shareOf(place) })));
	}

	/** Rows of as many corners each, every row joined to the one before. */
	rows(rows: Corner[][]): this {
		const first = this.part.phases.length;
		rows.flat().forEach((corner) => this.corner(corner));
		for (let row = 1; row < rows.length; row++) {
			this.join(first + (row - 1) * rows[row].length, rows[row].length);
		}
		return this;
	}

	private join(start: number, count: number): void {
		for (let index = start; index < start + count - 1; index++) {
			this.part.indices.push(index, index + 1, index + count);
			this.part.indices.push(index + 1, index + count + 1, index + count);
		}
	}

	private corner({ place, normal, share }: Corner): void {
		this.part.positions.push(...place);
		this.part.normals.push(...normal);
		this.part.paints.push(1 - share, share, 0);
		this.part.phases.push(share);
	}
}

function numbers(count: number): number[] {
	return Array.from({ length: count }, (_, index) => index);
}

/** Of a circle in the picture, clockwise from the top. */
function direction(share: number): [number, number] {
	return [Math.sin(share * fullTurn), Math.cos(share * fullTurn)];
}

const square: [number, number][] = [
	[-half, -half],
	[half, -half],
	[half, half],
	[-half, half]
];

function plate(builder: PieceBuilder): void {
	builder.flat(
		square.map(([x, y]) => [x, y, 0]),
		[0, 0, 1],
		upwards
	);
}

function floor(builder: PieceBuilder): void {
	builder.flat(
		square.map(([x, y]) => [x, 0, -y]),
		[0, 1, 0],
		away
	);
}

function triangle(builder: PieceBuilder): void {
	const places: Triple[] = [
		[-half, -half, 0],
		[half, -half, 0],
		[0, half, 0]
	];
	builder.flat(places, [0, 0, 1], upwards);
}

function disc(builder: PieceBuilder): void {
	const places = numbers(24).map((corner): Triple => {
		const [x, y] = direction(-corner / 24);
		return [x * half, y * half, 0];
	});
	builder.flat(places, [0, 0, 1], upwards);
}

function box(builder: PieceBuilder): void {
	for (const side of [-1, 1]) {
		const depth = side * half;
		const facing = square.map(([x, y]): [number, number] => [x * side, y]);
		builder.flat(
			facing.map(([x, y]) => [x, y, depth]),
			[0, 0, side],
			upwards
		);
		builder.flat(
			facing.map(([x, y]) => [depth, y, -x]),
			[side, 0, 0],
			upwards
		);
		builder.flat(
			facing.map(([x, y]) => [x, depth, -y]),
			[0, side, 0],
			upwards
		);
	}
}

/** Around the y axis, from its lowest row to its highest one. */
function turned(
	builder: PieceBuilder,
	columns: number,
	outline: { radius: number; y: number; normal: [number, number] }[]
): void {
	const rows = outline.map(({ radius, y, normal: [outwards, up] }) =>
		numbers(columns + 1).map((column) => {
			const [x, z] = direction(column / columns);
			const place: Triple = [x * radius, y, z * radius];
			return { place, normal: [x * outwards, up, z * outwards] as Triple, share: upwards(place) };
		})
	);
	builder.rows(rows);
}

/** A half ball, or a whole one, that is as high as wanted. */
function dome(from: number, to: number, rows: number, height: number, middle: number) {
	return numbers(rows + 1).map((row) => {
		const angle = from + ((to - from) * row) / rows;
		const [outwards, up] = [Math.cos(angle), Math.sin(angle)];
		const long = Math.hypot(outwards * height, up * half);
		return {
			radius: half * outwards,
			y: middle + height * up,
			normal: [(outwards * height) / long, (up * half) / long] as [number, number]
		};
	});
}

const quarter = fullTurn / 4;

function sphere(builder: PieceBuilder): void {
	turned(builder, 16, dome(-quarter, quarter, 10, half, 0));
}

/** Its ends are half balls, pressed to a quarter of a metre. */
function capsule(builder: PieceBuilder): void {
	turned(builder, 12, [
		...dome(-quarter, 0, 4, half / 2, -half / 2),
		...dome(0, quarter, 4, half / 2, half / 2)
	]);
}

function cylinder(builder: PieceBuilder): void {
	turned(builder, 16, [
		{ radius: half, y: -half, normal: [1, 0] },
		{ radius: half, y: half, normal: [1, 0] }
	]);
	for (const side of [-1, 1]) {
		const lid = numbers(16).map((corner): Triple => {
			const [x, z] = direction((side * corner) / 16);
			return [x * half, side * half, z * half];
		});
		builder.flat(lid, [0, side, 0], upwards);
	}
}

/** A quarter of a flat ring around the middle, from its top to its right. */
function arc(builder: PieceBuilder): void {
	const steps = 12;
	const row = (radius: number) =>
		numbers(steps + 1).map((step): Corner => {
			const [x, y] = direction(step / steps / 4);
			return { place: [x * radius, y * radius, 0], normal: [0, 0, 1], share: step / steps };
		});
	builder.rows([row(half - bandWidth), row(half)]);
}

/** The upper right corner of a square around the middle, from its left to its lower end. */
function corner(builder: PieceBuilder): void {
	const inner = half - bandWidth;
	const line = (reach: number): Corner[] => [
		{ place: [0, reach, 0], normal: [0, 0, 1], share: 0 },
		{ place: [reach, reach, 0], normal: [0, 0, 1], share: 0.5 },
		{ place: [reach, 0, 0], normal: [0, 0, 1], share: 1 }
	];
	builder.rows([line(inner), line(half)]);
}

/** A dot and a line are flat here; whoever draws them turns them to the viewer. */
const recipes: Record<PieceKind, (builder: PieceBuilder) => void> = {
	dot: plate,
	line: plate,
	bar: box,
	plate,
	floor,
	triangle,
	disc,
	box,
	sphere,
	cylinder,
	capsule,
	arc,
	corner
};

export function buildPiece(kind: PieceKind): Shape {
	const builder = new PieceBuilder();
	recipes[kind](builder);
	return { glow: builder.part, core: emptyPart(), body: emptyPart() };
}
