/** Puts the shape of an element together from tubes, plates and bars of light and from dark solid parts. */
import type { Triple } from './model';

/** How much a point shines in each of the three channels. */
export type Paint = Triple;

export interface ShapePart {
	positions: number[];
	normals: number[];
	paints: number[];
	/** How far along the shape a point is, from 0 to 1, for the effects that run along it. */
	phases: number[];
	indices: number[];
}

/** `glow` is coloured light, `core` its white middle and `body` dark metal and glass without light. */
export interface Shape {
	glow: ShapePart;
	core: ShapePart;
	body: ShapePart;
}

export interface LineStyle {
	radius: number;
	closed?: boolean;
	/** By the share of the line's length. */
	paint: (share: number) => Paint;
	phase?: (share: number) => number;
	/** Whether the middle of the line shines white. */
	core?: boolean;
}

export interface Corner {
	place: Triple;
	normal: Triple;
	paint: Paint;
	phase: number;
}

/** What a shape can be told to consist of. */
export interface ShapeMaker {
	/** A glowing tube along points. */
	line(path: Triple[], style: LineStyle): this;
	/** A pipe of dark metal. */
	pipe(path: Triple[], radius: number, closed?: boolean): this;
	/** A flat piece of light with corners in the order around it. */
	plate(places: Triple[], paints: Paint[], phase?: number): this;
	/** Dark glass or metal, seen from both sides. */
	solidPlate(places: Triple[]): this;
	solidBox(middle: Triple, size: Triple): this;
	/** A box of light, painted from its bottom to its top. */
	glowBox(middle: Triple, size: Triple, paints: [Paint, Paint], phases: [number, number]): this;
	/** Rings of corners joined into a skin of light, each ring from its first corner back to it. */
	skin(rings: Corner[][]): this;
}

const sides = 6;
const coreSides = 4;
/** How much of a tube's thickness its white middle takes. */
export const coreShare = 0.42;
const sharpestMiter = 2.2;

export const channelA: Paint = [1, 0, 0];
export const channelB: Paint = [0, 1, 0];
export const channelC: Paint = [0, 0, 1];
const unlit: Paint = [0, 0, 0];

export function blended(from: Paint, to: Paint, share: number): Paint {
	return from.map((part, index) => part + (to[index] - part) * share) as Paint;
}

export function dimmed(paint: Paint, factor: number): Paint {
	return paint.map((part) => part * factor) as Paint;
}

export function subtracted(first: Triple, second: Triple): Triple {
	return [first[0] - second[0], first[1] - second[1], first[2] - second[2]];
}

export function stretched(vector: Triple, factor: number): Triple {
	return [vector[0] * factor, vector[1] * factor, vector[2] * factor];
}

export function added(...vectors: Triple[]): Triple {
	const sum = (axis: number) => vectors.reduce((total, vector) => total + vector[axis], 0);
	return [sum(0), sum(1), sum(2)];
}

export function dot(first: Triple, second: Triple): number {
	return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

export function cross(first: Triple, second: Triple): Triple {
	return [
		first[1] * second[2] - first[2] * second[1],
		first[2] * second[0] - first[0] * second[2],
		first[0] * second[1] - first[1] * second[0]
	];
}

export function normalized(vector: Triple): Triple {
	return stretched(vector, 1 / (Math.hypot(...vector) || 1));
}

function emptyPart(): ShapePart {
	return { positions: [], normals: [], paints: [], phases: [], indices: [] };
}

function addCorner(part: ShapePart, { place, normal, paint, phase }: Corner): number {
	part.positions.push(...place);
	part.normals.push(...normal);
	part.paints.push(...paint);
	part.phases.push(phase);
	return part.phases.length - 1;
}

/** Directions across a line at one of its points, and how much wider the bend makes it. */
interface Frame {
	place: Triple;
	across: Triple;
	upright: Triple;
	widening: number;
	share: number;
}

function anyAcross(direction: Triple): Triple {
	if (Math.abs(direction[2]) < 0.9) {
		return [0, 0, 1];
	}
	return [1, 0, 0];
}

function framesOf(path: Triple[], closed: boolean): Frame[] {
	const last = path.length - 1;
	const points = path.map((place, index) => {
		let before = path[Math.max(0, index - 1)];
		let after = path[Math.min(last, index + 1)];
		if (closed) {
			before = path[(index + last) % path.length];
			after = path[(index + 1) % path.length];
		}
		const incoming = normalized(subtracted(place, before));
		const outgoing = normalized(subtracted(after, place));
		return { place, incoming, along: normalized(added(incoming, outgoing)) };
	});
	let upright = anyAcross(points[0].along);
	const frames = points.map(({ place, incoming, along }, index) => {
		upright = normalized(subtracted(upright, stretched(along, dot(upright, along))));
		let widening = 1;
		if (Math.hypot(...incoming) > 0) {
			widening = Math.min(sharpestMiter, 1 / Math.max(0.1, dot(incoming, along)));
		}
		const share = index / (path.length - Number(!closed));
		return { place, across: cross(along, upright), upright, widening, share };
	});
	if (closed) {
		frames.push({ ...frames[0], share: 1 });
	}
	return frames;
}

/** Makes the triangles of a shape. */
export class ShapeBuilder implements Shape, ShapeMaker {
	readonly glow = emptyPart();
	readonly core = emptyPart();
	readonly body = emptyPart();

	line(path: Triple[], style: LineStyle): this {
		const frames = framesOf(path, style.closed === true);
		this.sweep(this.glow, frames, style, style.radius, sides);
		if (style.core !== false) {
			this.sweep(this.core, frames, style, style.radius * coreShare, coreSides);
		}
		return this;
	}

	pipe(path: Triple[], radius: number, closed = false): this {
		const style = { radius, paint: () => unlit };
		this.sweep(this.body, framesOf(path, closed), style, radius, sides);
		return this;
	}

	plate(places: Triple[], paints: Paint[], phase = 0.5): this {
		this.fan(
			this.glow,
			places,
			paints,
			places.map(() => phase)
		);
		return this;
	}

	solidPlate(places: Triple[]): this {
		const flat = places.map(() => unlit);
		this.fan(
			this.body,
			places,
			flat,
			flat.map(() => 0)
		);
		return this;
	}

	solidBox(middle: Triple, size: Triple): this {
		this.box(this.body, middle, size, [unlit, unlit], [0, 0]);
		return this;
	}

	glowBox(middle: Triple, size: Triple, paints: [Paint, Paint], phases: [number, number]): this {
		this.box(this.glow, middle, size, paints, phases);
		return this;
	}

	skin(rings: Corner[][]): this {
		this.join(this.glow, rings);
		return this;
	}

	private sweep(
		part: ShapePart,
		frames: Frame[],
		{ paint, phase }: LineStyle,
		radius: number,
		sideCount: number
	): void {
		const rings = frames.map((frame) => {
			let place = frame.share;
			if (phase !== undefined) {
				place = phase(frame.share);
			}
			return Array.from({ length: sideCount }, (_, side) => {
				const angle = (side / sideCount) * 2 * Math.PI;
				const normal = added(
					stretched(frame.across, Math.cos(angle) * frame.widening),
					stretched(frame.upright, Math.sin(angle))
				);
				return {
					place: added(frame.place, stretched(normal, radius)),
					normal: normalized(normal),
					paint: paint(frame.share),
					phase: place
				};
			});
		});
		this.join(part, rings);
	}

	private join(part: ShapePart, rings: Corner[][]): void {
		const starts = rings.map((ring) => ring.map((corner) => addCorner(part, corner))[0]);
		for (let ring = 1; ring < rings.length; ring++) {
			this.band(part, starts[ring - 1], starts[ring], rings[ring].length);
		}
	}

	private band(part: ShapePart, near: number, far: number, count: number): void {
		for (let side = 0; side < count; side++) {
			const next = (side + 1) % count;
			part.indices.push(near + side, far + side, near + next);
			part.indices.push(near + next, far + side, far + next);
		}
	}

	private fan(part: ShapePart, places: Triple[], paints: Paint[], phases: number[]): void {
		const [first, second, third] = places;
		const normal = normalized(cross(subtracted(second, first), subtracted(third, first)));
		const corners = places.map((place, index) =>
			addCorner(part, { place, normal, paint: paints[index], phase: phases[index] })
		);
		for (let index = 2; index < corners.length; index++) {
			part.indices.push(corners[0], corners[index - 1], corners[index]);
		}
	}

	private box(
		part: ShapePart,
		[x, y, z]: Triple,
		size: Triple,
		[bottom, top]: [Paint, Paint],
		[bottomPhase, topPhase]: [number, number]
	): void {
		const [width, height, depth] = stretched(size, 0.5);
		const low = (across: number, deep: number): Triple => [
			x + across * width,
			y - height,
			z + deep * depth
		];
		const high = (across: number, deep: number): Triple => [
			x + across * width,
			y + height,
			z + deep * depth
		];
		const around = [
			[-1, 1],
			[1, 1],
			[1, -1],
			[-1, -1]
		];
		around.forEach(([across, deep], index) => {
			const [nextAcross, nextDeep] = around[(index + 1) % around.length];
			this.fan(
				part,
				[
					low(across, deep),
					low(nextAcross, nextDeep),
					high(nextAcross, nextDeep),
					high(across, deep)
				],
				[bottom, bottom, top, top],
				[bottomPhase, bottomPhase, topPhase, topPhase]
			);
		});
		const lid = around.map(([across, deep]) => high(across, deep));
		this.fan(
			part,
			lid,
			lid.map(() => top),
			lid.map(() => topPhase)
		);
	}
}
