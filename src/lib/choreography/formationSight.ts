/** How much of a written formation the player sees, for what stands out of view does nothing for a show. */
import { applied } from '#lib/elements/affine.ts';
import { matrixNumbers, rowsOf } from '#lib/elements/matrices.ts';
import { ShowPlayer, type ShowLights } from '#lib/elements/showPlayer.ts';
import type { Triple } from '#lib/elements/model.ts';
import { placedFormation } from './formationPlace';
import type { NetworkHeader } from './showNetwork';
import type { Choices } from './showWriter';

const eyeHeight = 1.7;
/** Half of what the player sees looking ahead, in metres for each metre of distance. */
const [halfWidth, halfHeight] = [1.1, 0.75];
const nearestSeen = 1;
/** Pieces are looked at in so many parts along their longest side. */
const partsOfPiece = 8;
/** All others are frames, whose edges all shine. */
const slimKinds = ['bar', 'dot'];
const edgesOfFrame = 4;

/** Nobody looks at the colours here. */
const anyLights: ShowLights = {
	palette: new Float64Array(15),
	driven: () => ({ rgb: [0, 0, 0], strength: 0 })
};
const noTurns = { ringAngle: () => 0, laserAngle: () => 0 };

/** Where a point is in view, or nothing if it is outside. */
function inView([x, y, z]: Triple): [number, number] | undefined {
	const distance = -z;
	if (distance < nearestSeen) {
		return undefined;
	}
	const [across, up] = [x / distance, (y - eyeHeight) / distance];
	if (Math.abs(across) > halfWidth || Math.abs(up) > halfHeight) {
		return undefined;
	}
	return [across, up];
}

function longestAxis(scale: Triple): number {
	return scale.indexOf(Math.max(...scale));
}

/** The length of a piece in view, of which only parts with both ends in view count. */
function seenLength(matrix: ReturnType<typeof rowsOf>, axis: number): number {
	let length = 0;
	let before: [number, number] | undefined;
	for (let part = 0; part <= partsOfPiece; part++) {
		const point: Triple = [0, 0, 0];
		point[axis] = part / partsOfPiece - 0.5;
		const here = inView(applied(matrix, point));
		if (here !== undefined && before !== undefined) {
			length += Math.hypot(here[0] - before[0], here[1] - before[1]);
		}
		before = here;
	}
	return length;
}

/** The length of all its pieces in view, where 1 is a line as long as something is far away. */
export function sightOf(header: NetworkHeader, choices: Choices): number {
	const { layers } = placedFormation(header, choices);
	const axis = longestAxis(layers[0].scale as Triple);
	const elements = layers.map((layer, index) => ({ ...layer, id: `${index}`, brightness: 1 }));
	const player = new ShowPlayer({ elements, groups: [], paths: {}, stage: [] });
	player.at({ beat: 0, beatsPerMinute: 0, isCalm: false, turns: noTurns, lights: anyLights });
	const length = player.copies.reduce(
		(sum, _, copy) => sum + seenLength(rowsOf(player.matrices, copy * matrixNumbers), axis),
		0
	);
	if (slimKinds.includes(layers[0].kind)) {
		return length;
	}
	return length * edgesOfFrame;
}
