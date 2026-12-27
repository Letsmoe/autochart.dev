/** Whether a saber has the size and the place in the hand that players expect, and a shape a size at all. */
import { SaberError, saberLimits, type SaberMesh } from '../model';

function metres(value: number): string {
	return `${value.toFixed(2)} m`;
}

/** A shape may stand anywhere around its origin, but has to be something that can be seen. */
export function assertFitsShow({ positions }: Pick<SaberMesh, 'positions'>): void {
	const farthest = positions.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
	if (!Number.isFinite(farthest) || farthest === 0) {
		throw new SaberError('There is nothing in this file.');
	}
	if (farthest > saberLimits.shapeReach) {
		throw new SaberError(
			`A shape may reach ${saberLimits.shapeReach} m from the origin. This one reaches ${metres(farthest)}; its size can be changed in the editor.`
		);
	}
}

/** Throws SaberError with what was measured. */
export function assertFitsHand({ positions }: Pick<SaberMesh, 'positions'>): void {
	let lowest = Infinity;
	let highest = -Infinity;
	let reach = 0;
	for (let start = 0; start < positions.length; start += 3) {
		lowest = Math.min(lowest, positions[start + 1]);
		highest = Math.max(highest, positions[start + 1]);
		reach = Math.max(reach, Math.hypot(positions[start], positions[start + 2]));
	}
	if (!Number.isFinite(lowest + highest + reach)) {
		throw new SaberError('This saber has no shape.');
	}
	const { lowestTip, highestTip, lowestEnd } = saberLimits;
	if (highest < lowestTip || highest > highestTip) {
		throw new SaberError(
			`The blade has to point up and end ${metres(lowestTip)} to ${metres(highestTip)} above the origin, where the hand is. This one ends at ${metres(highest)}.`
		);
	}
	if (lowest < lowestEnd) {
		throw new SaberError(
			`The handle may reach ${metres(-lowestEnd)} below the origin, where the hand is. This one reaches ${metres(-lowest)}.`
		);
	}
	if (reach > saberLimits.reach) {
		throw new SaberError(
			`A saber may reach ${metres(saberLimits.reach)} to the side. This one reaches ${metres(reach)}.`
		);
	}
}
