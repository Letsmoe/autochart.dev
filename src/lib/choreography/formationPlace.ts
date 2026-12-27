/** Where the pieces of a written formation stand: its choices as elements with copies. */
import { applied, combined, turned } from '#lib/elements/affine.ts';
import { plainArrangement } from '#lib/elements/kinds.ts';
import type { Arrangement, BuiltInKind, LightElement, Triple } from '#lib/elements/model.ts';
import type { NetworkHeader } from './showNetwork';
import type { Choices } from './showWriter';

/** An element for each layer into the distance, without ids and cues. */
export interface PlacedFormation {
	layers: Omit<LightElement, 'id'>[];
	/** From the player's place, which also says how far it may move. */
	distance: number;
	arrangement: Arrangement;
}

interface Look {
	kind: BuiltInKind;
	scale: Triple;
}

interface Outline {
	look: Look;
	arrangement: Arrangement;
}

/** How many lines draw the frame of a shape. */
const outlineSides: Record<string, number | undefined> = {
	plate: 4,
	block: 4,
	triangle: 3,
	ball: 16
};
const smallestOutline = 2;
const eyeHeight = 1.7;
const nearest = 9;
const farthest = 220;
const mostCopies = 48;
const mostLayers = 10;
/** How long something may look from the player's place. */
const longest = 1.3;
const [thinnest, thickest] = [0.05, 0.45];
const lineShare = 0.0045;
const slimmestFrame = 0.25;
const largeBall = 1.5;
/** How large the site's frames are; pieces are a metre. */
const [cubeSize, triangleSize, ringSize] = [1.98, 2.9, 3.1];
/** Further to the side than this, a formation stands on both sides of the lane. */
const besideLane = 2.5;
const smallestSpacing = 0.05;
const coversDegrees = [90, 180, 270, 360];
const twistDegrees = 22.5;
const plainTwist = 4;
const plainFanDegrees = 90;
const [tangent, radial] = [0, 1];

function spot({ tables }: NetworkHeader, choice: number): number {
	return tables.spots[choice];
}

function depthOf(header: NetworkHeader, { depth, depthStep }: Choices): Triple {
	const count = Math.min(mostLayers, header.tables.depths[depth]);
	if (count === 1 || depthStep === 0) {
		return [1, 0, 0];
	}
	const step = Math.min(header.tables.steps[depthStep - 1], farthest / count);
	return [count, step, count * step];
}

function middleOf(header: NetworkHeader, choices: Choices): Triple {
	const { x, y, z, spanX, spanZ } = choices;
	const halfDepth = Math.abs(spot(header, spanZ)) / 2;
	const away = Math.min(farthest, Math.max(nearest + halfDepth, header.tables.away[z]));
	let across = spot(header, x);
	// What reaches over the lane is centred on it
	if (Math.abs(across) < Math.abs(spot(header, spanX)) / 2) {
		across = 0;
	}
	return [across, spot(header, y) + eyeHeight, -away];
}

function lineThickness(distance: number): number {
	return Math.min(thickest, Math.max(thinnest, lineShare * distance));
}

/** Lines stay as thin as lines at every distance, and flat and solid shapes become frames. */
function lookOf(header: NetworkHeader, choices: Choices, distance: number): Look {
	const { tables, names } = header;
	const length = Math.min(tables.lengths[choices.length], longest * distance);
	const width = length * Math.max(tables.thick[choices.thick], slimmestFrame);
	const thickness = lineThickness(distance);
	switch (names.classes[choices.class]) {
		case 'plate':
			return { kind: 'cube', scale: [width / cubeSize, length / cubeSize, thickness / cubeSize] };
		case 'block':
			return { kind: 'cube', scale: [width / cubeSize, length / cubeSize, width / cubeSize] };
		case 'triangle':
			return { kind: 'neonTriangle', scale: [length / triangleSize, length / triangleSize, 1] };
		case 'ball':
			return ballLook(length, thickness);
		default:
			return { kind: 'bar', scale: [thickness, Math.max(length, 6 * thickness), thickness] };
	}
}

function ballLook(length: number, thickness: number): Look {
	if (length > largeBall) {
		return { kind: 'ring', scale: [length / ringSize, length / ringSize, 1] };
	}
	const size = Math.max(length, 4 * thickness);
	return { kind: 'dot', scale: [size, size, size] };
}

/** In a ring, lines point outwards by themselves; here they lie along it or into the distance. */
function withDirectionInRing({ kind, scale }: Look, along: number): Look {
	const [thickness, length] = scale;
	if (kind !== 'bar' || along === radial) {
		return { kind, scale };
	}
	if (along === tangent) {
		return { kind, scale: [length, thickness, thickness] };
	}
	return { kind, scale: [thickness, thickness, length] };
}

function ringOf(header: NetworkHeader, choices: Choices, distance: number): Arrangement {
	return {
		...plainArrangement,
		type: 'ring',
		count: Math.min(mostCopies, Math.max(3, header.tables.counts[choices.count])),
		radius: Math.min(header.tables.lengths[choices.ring], distance),
		degrees: coversDegrees[choices.covers]
	};
}

/** How long the pieces along a whole ring have to be to meet at its corners. */
function closedLength({ count, radius }: Arrangement): number {
	return 2 * radius * Math.tan(Math.PI / count);
}

/** Lines along a whole ring close it, for loose ends in several rings look like a tangle. */
function closedLook(look: Look, along: number, ring: Arrangement): Look {
	const isOutline = look.kind === 'bar' && along === tangent && ring.degrees === 360;
	if (!isOutline) {
		return look;
	}
	const [, ...thickness] = look.scale;
	return { ...look, scale: [closedLength(ring), ...thickness] };
}

/**
 * A single frame as a ring of a few lines, or nothing if it is something else. A frame of its own
 * would get thicker with its size, and glow too much.
 */
function outlineOf(header: NetworkHeader, choices: Choices, distance: number): Outline | undefined {
	const { tables, names } = header;
	const sides = outlineSides[names.classes[choices.class]];
	const size = Math.min(tables.lengths[choices.length], longest * distance);
	if (names.types[choices.type] !== 'single' || sides === undefined || size < smallestOutline) {
		return undefined;
	}
	const arrangement: Arrangement = {
		...plainArrangement,
		type: 'ring',
		count: sides,
		radius: size / 2,
		degrees: 360
	};
	const thickness = lineThickness(distance);
	const scale: Triple = [closedLength(arrangement), thickness, thickness];
	return { look: { kind: 'bar', scale }, arrangement };
}

/** A part of a ring starts at the top; turned back by half of it, it is an arch over the lane. */
function archLean(degrees: number): number {
	if (degrees >= 360) {
		return 0;
	}
	return -degrees / 2;
}

function fanOf(header: NetworkHeader, choices: Choices): Arrangement {
	let degrees = Math.abs(choices.twist - plainTwist) * twistDegrees;
	if (degrees === 0) {
		degrees = plainFanDegrees;
	}
	const count = Math.min(mostCopies, Math.max(2, header.tables.counts[choices.count]));
	return { ...plainArrangement, type: 'fan', count, degrees };
}

/** The spacing counts in the directions of the pieces, which may lean. */
function rowOf(header: NetworkHeader, choices: Choices, rotation: Triple): Arrangement {
	const count = Math.min(mostCopies, header.tables.counts[choices.count]);
	const spans = [choices.spanX, choices.spanY, choices.spanZ].map((choice) => spot(header, choice));
	const steps = spans.map((span) => span / Math.max(1, count - 1)) as Triple;
	if (Math.hypot(...steps) < smallestSpacing) {
		return { ...plainArrangement };
	}
	const back = combined(turned('z', -rotation[2]), turned('x', -rotation[0]));
	const twist = ((choices.twist - plainTwist) * twistDegrees) / Math.max(1, count - 1);
	return { ...plainArrangement, type: 'row', count, spacing: applied(back, steps), twist };
}

function arrangementOf(
	header: NetworkHeader,
	choices: Choices,
	rotation: Triple,
	distance: number
): Arrangement {
	switch (header.names.types[choices.type]) {
		case 'ring':
			return ringOf(header, choices, distance);
		case 'fan':
			return fanOf(header, choices);
		case 'row':
			return rowOf(header, choices, rotation);
		default:
			return { ...plainArrangement };
	}
}

/** A row is centred in x but begins at its element in y and z, so the element stands at its beginning. */
function startOf(middle: Triple, { type, count, spacing }: Arrangement, rotation: Triple): Triple {
	if (type !== 'row') {
		return middle;
	}
	const half = (count - 1) / 2;
	const turn = combined(turned('x', rotation[0]), turned('z', rotation[2]));
	const toMiddle = applied(turn, [0, spacing[1] * half, spacing[2] * half]);
	return middle.map((value, axis) => value - toMiddle[axis]) as Triple;
}

/** A single piece with layers is a row into the distance, which needs only one element. */
function singleRow(arrangement: Arrangement, rotation: Triple, count: number, step: number) {
	const back = combined(turned('z', -rotation[2]), turned('x', -rotation[0]));
	const spacing = applied(back, [0, 0, -step]);
	return { ...arrangement, type: 'row' as const, count, spacing };
}

export function placedFormation(header: NetworkHeader, choices: Choices): PlacedFormation {
	const [count, step, depth] = depthOf(header, choices);
	const middle = middleOf(header, choices);
	const distance = Math.hypot(...middle);
	let look = lookOf(header, choices, distance);
	let rotation: Triple = [
		-header.tables.tilts[choices.tilt],
		0,
		-header.tables.leans[choices.lean]
	];
	if (header.names.types[choices.type] === 'ring') {
		look = withDirectionInRing(look, choices.along);
		rotation = [0, 0, archLean(coversDegrees[choices.covers])];
	}
	let arrangement = arrangementOf(header, choices, rotation, distance);
	if (arrangement.type === 'ring') {
		look = closedLook(look, choices.along, arrangement);
	}
	const outline = outlineOf(header, choices, distance);
	if (outline !== undefined) {
		({ look, arrangement } = outline);
	}
	let layerCount = count;
	if (arrangement.type === 'single' && count > 1) {
		arrangement = singleRow(arrangement, rotation, count, step);
		layerCount = 1;
	}
	let mirror: LightElement['mirror'] = 'none';
	if (Math.abs(middle[0]) > besideLane || choices.mirrored === 1) {
		mirror = 'same';
	}
	const start = startOf(middle, arrangement, rotation);
	const first = Math.min(start[2] + depth / 2, -nearest / 2);
	const layers = Array.from({ length: layerCount }, (_, layer) => ({
		...look,
		rotation,
		arrangement,
		mirror,
		position: [start[0], start[1], first - layer * step] as Triple,
		brightness: 0
	}));
	return { layers, distance, arrangement };
}
