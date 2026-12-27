/**
 * A tiny network that was trained on recordings of a person playing. From a cut and the cuts around it, it gives the
 * path of the saber: the weights of a few bumps in time that add up to the hand's place and the blade's attitude.
 */
import network from './swingNetwork.json';

export interface NetworkSwing {
	seconds: number;
	x: number;
	y: number;
	cutX: number;
	cutY: number;
	isDot: boolean;
	arcOut: boolean;
	arcIn: boolean;
}

/** Grip, blade and the way the saber's top faces, x y z each. */
export const poseValues = 9;
const bumps = 25;
const stretchSeconds = 0.05;
const reachSeconds = 1.5;
const middleHeight = 1.4;
const simultaneousSeconds = 0.03;
const neighbourSteps = [-2, -1, 1, 2];
const absentNeighbour = [0, 0, 0, 0, 0, 0, 0];

interface Layer {
	outputs: number;
	weights: Float32Array;
	offsets: Float32Array;
}

function unpacked({ scale, data }: { scale: number; data: string }): Float32Array {
	const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
	const view = new DataView(bytes.buffer);
	return Float32Array.from(
		{ length: bytes.length / 2 },
		(_, index) => view.getInt16(index * 2, true) * scale
	);
}

const layers: Layer[] = network.layers.map(({ outputs, weights, offsets }) => ({
	outputs,
	weights: unpacked(weights),
	offsets: unpacked(offsets)
}));

function swingFacts({ x, y, cutX, cutY }: NetworkSwing): number[] {
	return [x, y - middleHeight, cutX, cutY];
}

function neighbourFacts(swing: NetworkSwing | undefined, moment: number): number[] {
	if (swing === undefined) {
		return absentNeighbour;
	}
	const away = swing.seconds - moment;
	const near = Math.sign(away) * Math.exp(-Math.abs(away) / 0.15);
	return [1, Math.tanh(away / 0.5), near, ...swingFacts(swing)];
}

function surroundings(swings: NetworkSwing[], index: number, others: NetworkSwing[]): number[] {
	const swing = swings[index];
	const moment = swing.seconds;
	let after = others.findIndex((other) => other.seconds >= moment - simultaneousSeconds);
	if (after < 0) {
		after = others.length;
	}
	const neighbours = neighbourSteps.map((step) => swings[index + step]);
	neighbours.push(others[after - 1], others[after], others[after + 1]);
	return [
		...swingFacts(swing),
		...[swing.isDot, swing.arcOut, swing.arcIn].map(Number),
		...neighbours.flatMap((neighbour) => neighbourFacts(neighbour, moment))
	];
}

function smoothUnit(value: number): number {
	return value / (1 + Math.exp(-value));
}

function through({ outputs, weights, offsets }: Layer, inputs: Float32Array): Float32Array {
	return Float32Array.from({ length: outputs }, (_, output) => {
		const row = output * inputs.length;
		return inputs.reduce(
			(sum, input, index) => sum + input * weights[row + index],
			offsets[output]
		);
	});
}

/** The path around one swing. The left hand's swings have to be mirrored, and so is its path. */
export function swingPath(
	swings: NetworkSwing[],
	index: number,
	others: NetworkSwing[],
	isRight: boolean
): Float32Array {
	const facts = surroundings(swings, index, others);
	facts.splice(7, 0, Number(isRight));
	let values = Float32Array.from(
		facts,
		(fact, input) => (fact - network.mean[input]) / network.spread[input]
	);
	for (const layer of layers.slice(0, -1)) {
		values = through(layer, values).map(smoothUnit);
	}
	return through(layers[layers.length - 1], values);
}

const widestStretch = Math.asinh(reachSeconds / stretchSeconds);

/** A cubic B-spline. */
function bump(distance: number): number {
	if (distance < 1) {
		return 2 / 3 - distance ** 2 + distance ** 3 / 2;
	}
	return Math.max(0, 2 - distance) ** 3 / 6;
}

/** Where a path is some time after its cut, or before it for times below 0. Farther away it stands still. */
export function pathAt(path: Float32Array, seconds: number): number[] {
	const near = Math.min(reachSeconds, Math.max(-reachSeconds, seconds));
	const stretched = Math.asinh(near / stretchSeconds);
	const place = ((stretched + widestStretch) / (2 * widestStretch)) * (bumps - 3) + 1;
	const values = new Array<number>(poseValues).fill(0);
	const first = Math.max(0, Math.floor(place) - 1);
	for (let index = first; index < Math.min(bumps, first + 4); index++) {
		const share = bump(Math.abs(place - index));
		values.forEach((_, value) => (values[value] += share * path[index * poseValues + value]));
	}
	return values;
}
