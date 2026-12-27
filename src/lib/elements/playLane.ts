/** Finds elements that would come in front of notes. */
import { BoxReach, type Bounds } from './boxReach';
import { changingBeats } from './cueTiming';
import { matrixNumbers } from './matrices';
import type { BuiltInKind, ElementShow, Motion, Triple } from './model';
import type { Shape, ShapePart } from './shapeBuilder';
import { shapeOf } from './shapes';
import { ShowPlayer, type ShowLights } from './showPlayer';
import { shapeOfElement } from './uploadedShapes';

/**
 * The space notes and walls travel through, with the player's head in it. Nothing outside of a box can hide
 * from somebody inside it what else is in it, so keeping it empty is enough.
 */
export const playLane: Bounds = { low: [-1.45, 0.05, -50], high: [1.45, 3, 1.2] };

const motionSamples = 12;
const usualStep = 1 / 8;
const mostSamples = 6000;
const beatsBeforeSong = 1000;

function partBounds(parts: ShapePart[]): Bounds {
	const low: Triple = [Infinity, Infinity, Infinity];
	const high: Triple = [-Infinity, -Infinity, -Infinity];
	for (const { positions } of parts) {
		positions.forEach((value, index) => {
			low[index % 3] = Math.min(low[index % 3], value);
			high[index % 3] = Math.max(high[index % 3], value);
		});
	}
	return { low, high };
}

const knownBounds = new WeakMap<Shape, Bounds>();

export function boundsOfShape(shape: Shape): Bounds {
	let bounds = knownBounds.get(shape);
	if (bounds === undefined) {
		bounds = partBounds([shape.glow, shape.body]);
		knownBounds.set(shape, bounds);
	}
	return bounds;
}

export function boundsOf(kind: BuiltInKind): Bounds {
	return boundsOfShape(shapeOf(kind));
}

/** Nobody looks at the colours here. */
const anyLights: ShowLights = {
	palette: new Float64Array(15),
	driven: () => ({ rgb: [0, 0, 0], strength: 0 })
};

function slowestRun({ elements, groups }: ElementShow): number {
	const runs = [...elements, ...groups]
		.map(({ motion }) => motion)
		.filter((motion): motion is Motion => motion !== undefined)
		.map(({ speed }) => 1 / (Math.abs(speed) || 1));
	return Math.max(0, ...runs);
}

/** Moments spread over everything the show does, and over one run of what goes on before and after its cues. */
function sampledMoments(show: ElementShow): number[] {
	const run = slowestRun(show);
	const resting = (from: number) =>
		Array.from({ length: motionSamples }, (_, sample) => from + (run * sample) / motionSamples);
	const beats = changingBeats(show);
	if (beats === undefined) {
		return resting(-beatsBeforeSong);
	}
	const [first, last] = beats;
	const count = Math.min(mostSamples, Math.ceil((last - first) / usualStep));
	const between = Array.from(
		{ length: count },
		(_, sample) => first + ((last - first) * sample) / count
	);
	return [...resting(-beatsBeforeSong), ...between, ...resting(last)];
}

/** Goes through a show bit by bit, because that takes long for a large one. */
export class LaneCheck {
	/** Elements of which a part was where notes travel. */
	readonly found = new Set<string>();
	private readonly player: ShowPlayer;
	private readonly moments: number[];
	private readonly lane = new BoxReach(playLane);
	/** Where each copy was when it was last looked at. */
	private readonly seen: Float64Array;
	private next = 0;

	constructor(show: ElementShow) {
		this.player = new ShowPlayer(show);
		this.moments = sampledMoments(show);
		this.seen = new Float64Array(this.player.matrices.length).fill(NaN);
	}

	/** Goes on for about so many milliseconds. Returns whether everything has been looked at. */
	run(milliseconds: number): boolean {
		const end = performance.now() + milliseconds;
		while (this.next < this.moments.length && performance.now() < end) {
			this.look(this.moments[this.next], this.next);
			this.next++;
		}
		return this.next === this.moments.length;
	}

	private look(beat: number, sample: number): void {
		// What follows the stage could be turned in any way
		const degrees = ((sample % motionSamples) / motionSamples) * 360;
		const turns = { ringAngle: () => degrees, laserAngle: () => degrees };
		this.player.at({ beat, beatsPerMinute: 0, isCalm: false, turns, lights: anyLights });
		const { copies, brightness } = this.player;
		for (let number = 0; number < copies.length; number++) {
			const { element } = copies[number].part;
			if (brightness[number] === 0 || this.found.has(element.id) || !this.hasMoved(number)) {
				continue;
			}
			if (this.isInLane(shapeOfElement(element), number)) {
				this.found.add(element.id);
			}
		}
	}

	/** Most copies stand still most of the time. */
	private hasMoved(number: number): boolean {
		const { matrices } = this.player;
		const end = (number + 1) * matrixNumbers;
		let hasMoved = false;
		for (let index = number * matrixNumbers; index < end; index++) {
			hasMoved ||= this.seen[index] !== matrices[index];
			this.seen[index] = matrices[index];
		}
		return hasMoved;
	}

	private isInLane(shape: Shape | undefined, number: number): boolean {
		const { lane } = this;
		const { matrices } = this.player;
		const at = number * matrixNumbers;
		if (shape === undefined || lane.isBeyond(boundsOfShape(shape), matrices, at)) {
			return false;
		}
		return lane.isReachedBy(shape.glow, matrices, at) || lane.isReachedBy(shape.body, matrices, at);
	}
}

/** The elements of which any part is where notes travel, at any time of the song. */
export function idsInLane(show: ElementShow): Set<string> {
	const check = new LaneCheck(show);
	check.run(Infinity);
	return check.found;
}
