/** Which of several written shows is the best: the one with the most to see that is still tidy. */
import type { NetworkHeader } from './showNetwork';
import type { Formation } from './showWriter';

const [manyCopies, crowded] = [4, 900];
const wantedPerPart = 1.6;
const partStretches = 4;

function piecesOf({ tables }: NetworkHeader, { choices }: Formation): number {
	return tables.counts[choices.count] * tables.depths[choices.depth];
}

/** From about 0 to 3 for a formation: whether it is a figure, goes into the depth and moves. */
function worthOf(header: NetworkHeader, formation: Formation): number {
	const { choices, acts } = formation;
	const isFigure = header.tables.counts[choices.count] >= manyCopies && choices.type > 0;
	const isDeep = header.tables.depths[choices.depth] >= manyCopies;
	const moving = acts.filter((act) => act.choices.move > 0).length / acts.length;
	return Number(isFigure) + Number(isDeep) + moving;
}

/** Higher is better. `stretchCount` is the length of the song. */
export function showScore(
	header: NetworkHeader,
	formations: Formation[],
	stretchCount: number
): number {
	const actCount = formations.reduce((sum, { acts }) => sum + acts.length, 0);
	const worth = formations.reduce(
		(sum, formation) => sum + worthOf(header, formation) * formation.acts.length,
		0
	);
	const lit = new Set(formations.flatMap(({ acts }) => acts.map(({ stretch }) => stretch)));
	const wanted = (stretchCount / partStretches) * wantedPerPart;
	const variety = Math.min(1, formations.length / wanted);
	const pieces = formations.reduce((sum, formation) => sum + piecesOf(header, formation), 0);
	const crowding = Math.max(0, Math.log2(pieces / (crowded * Math.max(1, wanted / 10))));
	return worth / Math.max(1, actCount) + variety + lit.size / stretchCount - crowding;
}
