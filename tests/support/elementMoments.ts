/** Asking shows for single values in tests. */
import { paletteOf } from '../../src/lib/elements/colorWeights';
import { stillStage } from '../../src/lib/elements/groupNodes';
import { matrixNumbers } from '../../src/lib/elements/matrices';
import type { ElementShow } from '../../src/lib/elements/model';
import { parseShow } from '../../src/lib/elements/parse';
import { lightNumbers, ShowPlayer, type ShowMoment } from '../../src/lib/elements/showPlayer';

const [left, right] = [
	[1, 0, 0],
	[0, 0, 1]
];
const white = [1, 1, 1];

/** Left is pure red and right pure blue; no light of the level is on. */
export function plainMoment(beat: number, isCalm = false): ShowMoment {
	return {
		beat,
		beatsPerMinute: 120,
		isCalm,
		turns: stillStage,
		lights: {
			palette: paletteOf([left, right, white, left, right]),
			driven: () => ({ rgb: [0, 0, 0], strength: 0 })
		}
	};
}

export function showOf(elements: object[], more: object = {}): ElementShow {
	return parseShow({ version: 1, elements, ...more });
}

export interface CopyMoment {
	id: string;
	/** Of its middle. */
	place: number[];
	matrix: number[];
	brightness: number;
	/** Of its first channel. */
	color: number[];
}

function rounded(numbers: ArrayLike<number>): number[] {
	return Array.from(numbers, (value) => Number(value.toFixed(4)) + 0);
}

export function copiesOf(player: ShowPlayer): CopyMoment[] {
	return player.copies.map(({ part }, number) => {
		const [matrixAt, lightAt] = [number * matrixNumbers, number * lightNumbers];
		const matrix = rounded(player.matrices.subarray(matrixAt, matrixAt + matrixNumbers));
		return {
			id: part.element.id,
			matrix,
			place: matrix.slice(9),
			brightness: rounded([player.brightness[number]])[0],
			color: rounded(player.lights.subarray(lightAt, lightAt + 3))
		};
	});
}

export function copiesAt(show: ElementShow, beat: number, isCalm = false): CopyMoment[] {
	const player = new ShowPlayer(show);
	player.at(plainMoment(beat, isCalm));
	return copiesOf(player);
}
