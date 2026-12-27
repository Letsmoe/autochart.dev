/** The twenty ready-made shapes. They are about three metres large and face the player along z. */
import { isPiece, type BuiltInKind, type ShapeKind, type Triple } from './model';
import { buildPiece } from './pieces';
import {
	added,
	blended,
	channelA,
	channelB,
	channelC,
	cross,
	dimmed,
	ShapeBuilder,
	stretched,
	subtracted,
	type Paint,
	type Shape,
	type ShapeMaker,
	type ShapePart
} from './shapeBuilder';

const fullTurn = 2 * Math.PI;

const onlyA = () => channelA;
const onlyB = () => channelB;
const onlyC = () => channelC;
const fromAToB = (share: number) => blended(channelA, channelB, share);

function onCircle(radius: number, turn: number, z = 0): Triple {
	return [radius * Math.sin(turn * fullTurn), radius * Math.cos(turn * fullTurn), z];
}

/** Points around a circle, clockwise from the top. */
function circle(radius: number, corners: number, start = 0, z = 0): Triple[] {
	return Array.from({ length: corners }, (_, index) =>
		onCircle(radius, start + index / corners, z)
	);
}

function arc(radius: number, from: number, to: number, steps: number): Triple[] {
	return Array.from({ length: steps + 1 }, (_, index) =>
		onCircle(radius, from + ((to - from) * index) / steps)
	);
}

function numbers(count: number): number[] {
	return Array.from({ length: count }, (_, index) => index);
}

/** Points with more of them between the corners, so that colours can change smoothly along the edges. */
function refined(corners: Triple[], steps: number): Triple[] {
	return corners.flatMap((corner, index) => {
		const next = corners[(index + 1) % corners.length];
		return numbers(steps).map((step) => blended(corner, next, step / steps));
	});
}

function neonBar(shape: ShapeMaker): void {
	const path = numbers(9).map((step): Triple => [0, -1.45 + (step / 8) * 2.9, 0]);
	shape.line(path, { radius: 0.05, paint: fromAToB });
	for (const end of [-1, 1]) {
		shape.solidBox([0, end * 1.55, 0], [0.17, 0.22, 0.17]);
		shape.solidBox([0, end * 1.4, 0], [0.12, 0.08, 0.12]);
	}
}

function searchlight(shape: ShapeMaker): void {
	const height = 7;
	const cone = (widest: number, strength: number) =>
		numbers(9).map((ring) => {
			const share = ring / 8;
			const radius = 0.13 + widest * share;
			const paint = dimmed(channelA, strength * (1 - share) ** 1.7);
			return circle(radius, 18).map(([x, z]) => ({
				place: [x, 0.35 + height * share, z] as Triple,
				normal: [x / radius, 0, z / radius] as Triple,
				paint,
				phase: share
			}));
		});
	shape.skin(cone(1.05, 0.3)).skin(cone(0.55, 0.4)).skin(cone(0.16, 0.8));
	const lens = circle(0.16, 14).map(([x, z]): Triple => [x, 0.36, z]);
	shape.line(lens, { radius: 0.035, closed: true, paint: onlyB });
	shape.solidBox([0, 0.16, 0], [0.42, 0.32, 0.42]);
	shape.solidBox([0, -0.02, 0], [0.62, 0.08, 0.62]);
}

function ring(shape: ShapeMaker): void {
	shape.line(circle(1.5, 48), { radius: 0.045, closed: true, paint: onlyA });
	shape.line(circle(1.32, 48, 0, 0.05), {
		radius: 0.016,
		closed: true,
		paint: onlyB,
		core: false
	});
	shape.pipe(circle(1.41, 48, 0, 0.08), 0.03, true);
}

function splitRing(shape: ShapeMaker): void {
	const paints = [onlyA, onlyB];
	for (const part of numbers(6)) {
		const start = part / 6;
		shape.line(arc(1.5, start + 0.02, start + 1 / 6 - 0.02, 8), {
			radius: 0.05,
			paint: paints[part % 2],
			phase: (share) => start + share / 6
		});
		const inner = arc(1.28, start + 0.045, start + 1 / 6 - 0.045, 6);
		shape.line(inner, { radius: 0.018, paint: paints[(part + 1) % 2], core: false });
		const mark = [onCircle(1.36, start), onCircle(1.72, start)];
		shape.line(mark, { radius: 0.028, paint: onlyC, phase: () => start });
	}
}

function hexagon(shape: ShapeMaker): void {
	shape.line(circle(1.5, 6), { radius: 0.05, closed: true, paint: onlyA });
	shape.line(circle(1.15, 6, 1 / 12, 0.12), { radius: 0.03, closed: true, paint: onlyB });
	const glass = circle(1.02, 6, 1 / 12, 0.12);
	shape.plate(
		glass,
		glass.map((_, index) => dimmed(channelC, 0.05 + 0.05 * (index % 3)))
	);
	for (const corner of numbers(6)) {
		shape.pipe([onCircle(1.5, corner / 6), onCircle(1.15, corner / 6 + 1 / 12, 0.12)], 0.018);
	}
}

/** The three corners of a triangle each have a channel, which blend along its sides. */
function neonTriangle(shape: ShapeMaker): void {
	const paints = [channelC, channelB, channelA];
	const around = (share: number): Paint => {
		const place = (share % 1) * 3;
		const corner = Math.floor(place) % 3;
		return blended(paints[corner], paints[(corner + 1) % 3], place % 1);
	};
	const frame = (radius: number, z: number) =>
		refined(circle(radius, 3), 8).map(([x, y]): Triple => [x, y, z]);
	shape.line(frame(1.7, 0), { radius: 0.05, closed: true, paint: around });
	shape.line(frame(1.45, 0.25), { radius: 0.022, closed: true, paint: around, core: false });
	shape.line(frame(1.2, 0.5), { radius: 0.012, closed: true, paint: around, core: false });
	shape.pipe(circle(1.62, 3, 0, 0.12), 0.03, true);
}

function star(shape: ShapeMaker): void {
	const outline = numbers(10).map((corner) => onCircle([1.6, 0.68][corner % 2], corner / 10));
	const wave = (share: number) => 0.5 + 0.5 * Math.cos(share * 5 * fullTurn);
	shape.line(refined(outline, 4), {
		radius: 0.042,
		closed: true,
		paint: (share) => blended(channelB, channelA, wave(share)),
		phase: wave
	});
	for (const corner of numbers(10)) {
		const [here, next] = [outline[corner], outline[(corner + 1) % 10]];
		const tint = [channelA, channelB];
		const raised: Triple = [0, 0, 0.3];
		shape.plate(
			[here, next, raised],
			[dimmed(tint[corner % 2], 0.16), dimmed(tint[(corner + 1) % 2], 0.16), dimmed(channelB, 0.4)]
		);
	}
}

function diamond(shape: ShapeMaker): void {
	const [top, bottom]: Triple[] = [
		[0, 1.7, 0],
		[0, -1.7, 0]
	];
	const belt = numbers(4).map((corner): Triple => {
		const [x, z] = onCircle(0.85, corner / 4);
		return [x, 0, z];
	});
	const steps = (from: Triple, to: Triple) => numbers(6).map((step) => blended(from, to, step / 5));
	shape.line(belt, { radius: 0.035, closed: true, paint: onlyC });
	belt.forEach((corner, index) => {
		const next = belt[(index + 1) % belt.length];
		shape.line(steps(top, corner), {
			radius: 0.03,
			paint: (share) => blended(channelA, channelC, share * 0.8),
			phase: (share) => 1 - share / 2
		});
		shape.line(steps(bottom, corner), {
			radius: 0.03,
			paint: (share) => blended(channelB, channelC, share * 0.8),
			phase: (share) => share / 2
		});
		const faint = dimmed(channelC, 0.05);
		shape.plate([top, corner, next], [dimmed(channelA, 0.22), faint, faint], 0.75);
		shape.plate([bottom, corner, next], [dimmed(channelB, 0.22), faint, faint], 0.25);
	});
}

function cubeEdges(size: number): [Triple, Triple][] {
	const corners = numbers(4).map((corner): Triple => {
		const [x, z] = onCircle(size * Math.SQRT2, corner / 4 + 1 / 8);
		return [x, -size, z];
	});
	return corners.flatMap((corner, index): [Triple, Triple][] => {
		const next = corners[(index + 1) % 4];
		const up: Triple = [0, 2 * size, 0];
		return [
			[corner, next],
			[added(corner, up), added(next, up)],
			[corner, added(corner, up)]
		];
	});
}

function cube(shape: ShapeMaker): void {
	const size = 0.95;
	for (const [from, to] of cubeEdges(size)) {
		const heights = [from, to].map((place) => (place[1] + size) / (2 * size));
		const heightAt = (share: number) => heights[0] + (heights[1] - heights[0]) * share;
		const path = numbers(5).map((step) => blended(from, to, step / 4));
		shape.line(path, {
			radius: 0.04,
			paint: (share) => fromAToB(heightAt(share)),
			phase: heightAt
		});
	}
	for (const [from, to] of cubeEdges(0.42)) {
		shape.line([from, to], { radius: 0.024, paint: onlyC, core: false });
	}
}

function helix(shape: ShapeMaker): void {
	const height = 4;
	const turns = 2;
	const strand = (start: number) => (step: number) => {
		const share = step / 40;
		const [x, z] = onCircle(0.55, start + share * turns);
		return [x, (share - 0.5) * height, z] as Triple;
	};
	const [first, second] = [strand(0), strand(0.5)];
	shape.line(numbers(41).map(first), { radius: 0.045, paint: onlyA });
	shape.line(numbers(41).map(second), { radius: 0.045, paint: onlyB });
	for (const step of numbers(13)) {
		const place = step * 3 + 2;
		shape.line([first(place), second(place)], {
			radius: 0.014,
			paint: onlyC,
			phase: () => place / 40,
			core: false
		});
	}
}

function wave(shape: ShapeMaker): void {
	const steps = 44;
	const line = (height: number, swing: number, shift: number) =>
		numbers(steps + 1).map((step): Triple => {
			const share = step / steps;
			const fade = Math.sin(share * Math.PI);
			const y = height + swing * fade * Math.sin((share * 3 + shift) * fullTurn);
			return [(share - 0.5) * 9, y, 0];
		});
	shape.line(line(0.55, 0.42, 0), { radius: 0.035, paint: onlyA });
	shape.line(line(-0.55, 0.42, 0.5), { radius: 0.035, paint: onlyB });
	shape.line(line(0, 0.24, 0.25), { radius: 0.016, paint: onlyC, core: false });
}

function archPath(radius: number, legs: number): Triple[] {
	const bow = arc(radius, -0.25, 0.25, 22).map(([x, y]): Triple => [x, y + legs, 0]);
	return [[-radius, 0, 0], ...bow, [radius, 0, 0]];
}

function arch(shape: ShapeMaker): void {
	shape.line(archPath(3.3, 1.8), { radius: 0.065, paint: onlyA });
	shape.line(archPath(2.95, 1.8), { radius: 0.025, paint: onlyB, core: false });
	shape.pipe(archPath(3.13, 1.8), 0.05);
	for (const side of [-1, 1]) {
		shape.solidBox([side * 3.13, 0.12, 0], [0.75, 0.24, 0.5]);
	}
}

function chevrons(shape: ShapeMaker): void {
	const paints = [onlyA, onlyB, onlyC];
	paints.forEach((paint, index) => {
		const low = -1.25 + index * 0.95;
		const phase = () => (index + 0.5) / 3;
		const arrow: Triple[] = [
			[-0.95, low, 0],
			[0, low + 0.75, 0],
			[0.95, low, 0]
		];
		shape.line(arrow, { radius: 0.06, paint, phase });
		const inner = arrow.map(([x, y]): Triple => [x * 0.78, y + 0.3 - Math.abs(x) * 0.12, 0]);
		shape.line(inner, { radius: 0.016, paint, phase, core: false });
	});
}

const soundHeights = [3, 5, 8, 6, 9, 7, 10, 6, 7, 4, 2];

function equalizer(shape: ShapeMaker): void {
	const step = 0.3;
	soundHeights.forEach((height, column) => {
		const x = (column - (soundHeights.length - 1) / 2) * 0.36;
		for (const level of numbers(height)) {
			const shares = [level / 10, (level + 1) / 10];
			const paints = shares.map((share) => dimmed(fromAToB(share), 0.75)) as [Paint, Paint];
			const middle: Triple = [x, 0.3 + level * step, 0];
			shape.glowBox(middle, [0.27, 0.2, 0.1], paints, [shares[0], shares[1]]);
		}
	});
	shape.solidBox([0, 0.06, 0], [soundHeights.length * 0.36 + 0.2, 0.12, 0.4]);
}

function laserFan(shape: ShapeMaker): void {
	const beams = 7;
	for (const beam of numbers(beams)) {
		const lean = (beam / (beams - 1) - 0.5) * 0.2;
		const length = 8 - Math.abs(beam - 3) * 0.7;
		const path = numbers(9).map((step) => {
			const [x, y] = onCircle(0.25 + (length * step) / 8, lean);
			return [x, y, 0] as Triple;
		});
		shape.line(path, {
			radius: 0.024,
			paint: (share) => dimmed(fromAToB(share), (1 - share) ** 0.7)
		});
	}
	shape.solidBox([0, 0.08, 0], [0.9, 0.16, 0.5]);
	shape.solidBox([0, 0.22, 0], [0.5, 0.14, 0.32]);
}

function panel(shape: ShapeMaker): void {
	const [width, height] = [0.95, 1.5];
	const corners: Triple[] = [
		[-width, -height, 0],
		[width, -height, 0],
		[width, height, 0],
		[-width, height, 0]
	];
	const acrossOf = ([x]: Triple) => (x / width + 1) / 2;
	const rim = refined(corners, 6);
	shape.line(rim, {
		radius: 0.03,
		closed: true,
		paint: (share) => fromAToB(acrossOf(rim[Math.round(share * rim.length) % rim.length]))
	});
	const behind = corners.map((corner) => added(corner, [0, 0, -0.03]));
	shape.solidPlate(behind);
	shape.plate(
		corners,
		corners.map((corner) => dimmed(fromAToB(acrossOf(corner)), 0.16))
	);
	for (const stripe of numbers(3)) {
		const left = -width + 0.25 + stripe * 0.34;
		const slant: Triple[] = [
			[left, -height * 0.8, 0.02],
			[left + 0.1, -height * 0.8, 0.02],
			[left + 0.75, height * 0.8, 0.02],
			[left + 0.65, height * 0.8, 0.02]
		];
		const faint = dimmed(channelC, 0.05);
		const bright = dimmed(channelC, 0.3);
		shape.plate(slant, [faint, faint, bright, bright], (stripe + 0.5) / 3);
	}
}

/** One pointed prism that grows from `foot` along `direction`. */
function crystal(shape: ShapeMaker, foot: Triple, direction: Triple, width: number, paint: Paint) {
	const corner = (height: number, radius: number) => (index: number) => {
		const [x, z] = onCircle(radius, index / 5);
		return added(foot, stretched(direction, height), [x, 0, z]);
	};
	const low = numbers(5).map(corner(0, width * 0.7));
	const wide = numbers(5).map(corner(0.72, width));
	const tip = added(foot, direction);
	for (const index of numbers(5)) {
		const next = (index + 1) % 5;
		const light = 0.1 + 0.07 * (index % 3);
		const body = dimmed(paint, light);
		const bright = blended(dimmed(paint, light * 1.6), channelC, 0.12);
		shape.plate(
			[low[index], low[next], wide[next], wide[index]],
			[body, body, bright, bright],
			0.3
		);
		shape.plate([wide[index], wide[next], tip], [bright, bright, dimmed(channelC, 0.6)], 0.85);
		shape.line([low[index], wide[index], tip], {
			radius: 0.014,
			paint: (share) => blended(paint, channelC, share ** 3 * 0.8),
			core: false
		});
	}
}

function crystals(shape: ShapeMaker): void {
	crystal(shape, [0, 0, 0], [0.1, 3, 0], 0.42, channelA);
	crystal(shape, [-0.55, 0, 0.15], [-0.6, 1.9, 0.2], 0.27, channelB);
	crystal(shape, [0.6, 0, 0.1], [0.75, 1.6, 0.1], 0.24, channelB);
	crystal(shape, [0.2, 0, 0.5], [0.25, 1, 0.55], 0.18, channelA);
	crystal(shape, [-0.35, 0, -0.4], [-0.45, 2.3, -0.5], 0.22, channelB);
	shape.solidBox([0, 0.03, 0], [2, 0.1, 1.4]);
}

function orb(shape: ShapeMaker): void {
	const radius = 0.9;
	const ball = (size: number, paintAt: (height: number) => Paint) =>
		numbers(11).map((row) => {
			const lift = -Math.cos((row / 10) * Math.PI);
			const wide = Math.max(0.001, Math.sqrt(1 - lift * lift));
			return circle(1, 16).map(([x, z]) => ({
				place: stretched([x * wide, lift, z * wide], size),
				normal: [x * wide, lift, z * wide] as Triple,
				paint: paintAt((lift + 1) / 2),
				phase: (lift + 1) / 2
			}));
		});
	shape.skin(ball(radius, (height) => dimmed(fromAToB(height), 0.14)));
	shape.skin(ball(radius * 0.62, (height) => dimmed(fromAToB(height), 0.2)));
	shape.skin(ball(radius * 0.3, () => channelC));
	for (const lean of numbers(3)) {
		const hoop = circle(radius * 1.22, 32).map(([x, y]): Triple => {
			const angle = (lean / 3) * Math.PI + 0.4;
			return [x, y * Math.cos(angle), y * Math.sin(angle)];
		});
		shape.line(hoop, {
			radius: 0.02,
			closed: true,
			paint: (share) => fromAToB(0.5 + 0.5 * Math.cos(share * fullTurn))
		});
	}
}

function portal(shape: ShapeMaker): void {
	const rings = 6;
	for (const index of numbers(rings)) {
		const share = index / (rings - 1);
		shape.line(circle(1.6 - share * 1.15, 32, 0, -share * 1.2), {
			radius: 0.045 - share * 0.028,
			closed: true,
			paint: () => fromAToB(share),
			phase: () => 1 - share,
			core: index === 0
		});
	}
	for (const arm of numbers(6)) {
		const path = numbers(12).map((step) => {
			const share = step / 11;
			return onCircle(1.55 - share * 1.4, arm / 6 + share * 0.45, -share * 1.3);
		});
		shape.line(path, {
			radius: 0.02,
			paint: (share) => dimmed(channelC, 1 - share * 0.6),
			phase: (share) => 1 - share,
			core: false
		});
	}
	const middle = circle(0.5, 20, 0, -1.25);
	shape.plate(
		middle,
		middle.map(() => dimmed(channelB, 0.25)),
		0
	);
}

function wings(shape: ShapeMaker): void {
	for (const side of [-1, 1]) {
		const paint = [channelA, channelB][Number(side > 0)];
		for (const feather of numbers(6)) {
			const reach = 3.4 - feather * 0.36;
			const rise = 1.5 - feather * 0.52;
			const path = numbers(13).map((step): Triple => {
				const share = step / 12;
				const lift = rise * share + 0.55 * Math.sin(share * Math.PI) - 0.5 * share ** 3;
				return [side * (0.3 + reach * share), lift - feather * 0.14, -feather * 0.05];
			});
			shape.line(path, {
				radius: 0.042 - feather * 0.004,
				paint: (share) => blended(paint, channelC, share ** 4),
				phase: (share) => (share + feather * 0.12) / 1.6
			});
		}
	}
}

/** Also used to take a shape apart into pieces. */
export const recipes: Record<ShapeKind, (shape: ShapeMaker) => void> = {
	neonBar,
	searchlight,
	ring,
	splitRing,
	hexagon,
	neonTriangle,
	star,
	diamond,
	cube,
	helix,
	wave,
	arch,
	chevrons,
	equalizer,
	laserFan,
	panel,
	crystals,
	orb,
	portal,
	wings
};

const built = new Map<BuiltInKind, Shape>();

function buildShape(kind: BuiltInKind): Shape {
	if (isPiece(kind)) {
		return buildPiece(kind);
	}
	const builder = new ShapeBuilder();
	recipes[kind](builder);
	return builder;
}

/** The same shape for the same kind. */
export function shapeOf(kind: BuiltInKind): Shape {
	let shape = built.get(kind);
	if (shape === undefined) {
		shape = buildShape(kind);
		built.set(kind, shape);
	}
	return shape;
}

export const sidesOfBox = 6;

/** Square metres of light, each counted by how brightly it is painted. */
export function litArea({ positions, paints, indices }: ShapePart): number {
	let area = 0;
	for (let index = 0; index < indices.length; index += 3) {
		const corners = indices.slice(index, index + 3);
		const [first, second, third] = corners.map(
			(corner) => positions.slice(corner * 3, corner * 3 + 3) as Triple
		);
		const doubled = Math.hypot(...cross(subtracted(second, first), subtracted(third, first)));
		const paint = corners
			.flatMap((corner) => paints.slice(corner * 3, corner * 3 + 3))
			.reduce((sum, share) => sum + share, 0);
		area += ((doubled / 2) * paint) / 3;
	}
	return area;
}

/** How much light a shape gives compared to a piece of the same scale. See `flashLimit.ts`. */
export function lightSizeOf(shape: Shape): number {
	return litArea(shape.glow) / sidesOfBox;
}

const sizes = new Map<BuiltInKind, number>();

export function lightSize(kind: BuiltInKind): number {
	if (isPiece(kind)) {
		return 1;
	}
	let size = sizes.get(kind);
	if (size === undefined) {
		size = lightSizeOf(shapeOf(kind));
		sizes.set(kind, size);
	}
	return size;
}
