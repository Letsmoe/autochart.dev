/** The rows of bars beside the track, which the song moves. */
import * as THREE from 'three';
import type { PlacedPart } from './stageBatches';

const barsPerRow = 64;
/** The level at which bars reach as far as in the table. */
const tableLevel = 2;
/** Of the bars that come out of the deep, in metres. */
const longBar = 10;

/** Metres a bar moves for each level, and how many bars at the start of its row show the lowest frequency. */
interface BarMotion {
	reach: number;
	lowBars: number;
}

const longMotion: BarMotion = { reach: 4, lowBars: 1 };
const shortMotion: BarMotion = { reach: 1, lowBars: 2 };

interface Bar {
	part: PlacedPart;
	/** Where the table has it. */
	place: THREE.Matrix4;
	/** Which of the song's levels moves it. */
	level: number;
	/** How it changes with every level: where it is, or how tall it is if it is flat without music. */
	step: THREE.Vector3;
	isFlat: boolean;
}

function axisOf(matrix: THREE.Matrix4, column: number): THREE.Vector3 {
	return new THREE.Vector3().setFromMatrixColumn(matrix, column);
}

function upwards(way: THREE.Vector3): THREE.Vector3 {
	if (way.y < 0) {
		return way.negate();
	}
	return way;
}

function barOf(part: PlacedPart, index: number): Bar {
	const place = part.matrix.clone();
	const numberInRow = index % barsPerRow;
	const way = axisOf(place, 2);
	const length = way.length();
	if (axisOf(place, 1).length() === 0) {
		const step = axisOf(place, 2).cross(axisOf(place, 0)).normalize();
		return { part, place, level: numberInRow, step, isFlat: true };
	}
	let motion = shortMotion;
	if (length > longBar) {
		motion = longMotion;
	}
	return {
		part,
		place,
		level: Math.max(0, numberInRow - motion.lowBars + 1),
		step: upwards(way).setLength(motion.reach),
		isFlat: false
	};
}

export class BarRows {
	/** The nodes of the stage with bars in them. */
	readonly nodes: number[];
	private readonly bars: Bar[];
	private readonly shown = new Float32Array(barsPerRow).fill(-1);

	/** `parts` in the order of the table. */
	constructor(parts: PlacedPart[]) {
		this.bars = parts.map(barOf);
		this.nodes = [...new Set(parts.map(({ node }) => node))];
	}

	/** Places the parts within their nodes; false if they are there already. */
	move(levels: Float32Array): boolean {
		if (this.shown.every((level, index) => level === levels[index])) {
			return false;
		}
		this.shown.set(levels);
		this.bars.forEach((bar) => this.moveBar(bar, levels[bar.level]));
		return true;
	}

	private moveBar({ part, place, step, isFlat }: Bar, level: number): void {
		const { elements } = part.matrix.copy(place);
		let column = 12;
		let amount = level - tableLevel;
		if (isFlat) {
			column = 4;
			amount = level;
		}
		elements[column] += step.x * amount;
		elements[column + 1] += step.y * amount;
		elements[column + 2] += step.z * amount;
	}
}
