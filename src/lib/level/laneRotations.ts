/** From which side of the player objects come, in the difficulties that turn the player. */
import type { RotationEvent } from './model';

/** Degrees by which the game's own levels turn. */
export const turnStep = 15;
/** To each side. */
const mostDegrees: Partial<Record<string, number>> = { '90Degree': 45 };
export const rotatingCharacteristics = ['360Degree', '90Degree'];

export function isRotating({ characteristic }: { characteristic: string }): boolean {
	return rotatingCharacteristics.includes(characteristic);
}

/** The same side as a number above -180 and up to 180. */
export function normalizedDegrees(degrees: number): number {
	const turned = ((degrees % 360) + 360) % 360;
	if (turned > 180) {
		return turned - 360;
	}
	return turned;
}

/** The nearest side from which objects may come. */
export function allowedRotation(characteristic: string, degrees: number): number {
	const normalized = normalizedDegrees(degrees);
	const most = mostDegrees[characteristic];
	if (most === undefined) {
		return normalized;
	}
	return Math.min(most, Math.max(-most, normalized));
}

interface Turn {
	beat: number;
	isLate: boolean;
	/** The sum of all turns so far. */
	rotation: number;
}

function turnsOf(events: readonly RotationEvent[]): Turn[] {
	let rotation = 0;
	return [...events]
		.sort((first, second) => first.beat - second.beat || first.late - second.late)
		.map(({ beat, late, degrees }) => {
			rotation += degrees;
			return { beat, isLate: late === 1, rotation };
		});
}

type RotationLookup = (beat: number) => number;

function lookupIn(turns: Turn[]): RotationLookup {
	return (beat) => {
		let low = 0;
		let high = turns.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			const turn = turns[middle];
			if (turn.beat < beat || (turn.beat === beat && !turn.isLate)) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		if (low === 0) {
			return 0;
		}
		return normalizedDegrees(turns[low - 1].rotation);
	};
}

const lookups = new WeakMap<readonly RotationEvent[], RotationLookup>();

/**
 * Gives the degrees clockwise from straight ahead, above -180 and up to 180, from which an object at a beat
 * comes. The ends of arcs and chains each have that of their own beat. Goes by the identity of the list.
 */
export function laneRotations(events: readonly RotationEvent[]): RotationLookup {
	const known = lookups.get(events);
	if (known !== undefined) {
		return known;
	}
	const lookup = lookupIn(turnsOf(events));
	lookups.set(events, lookup);
	return lookup;
}

/** The same for a single object. */
export function laneRotationAt(events: readonly RotationEvent[], beat: number): number {
	return laneRotations(events)(beat);
}
