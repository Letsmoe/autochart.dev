/** In which order a delay goes through the members of a group. */
import {
	isGroup,
	memberId,
	type ElementGroup,
	type MemberOrder,
	type Thing,
	type Triple
} from './model';

/** Metres within which members are equally far away. */
const sameDistance = 0.001;
const stateCount = 2 ** 32;

export interface MemberRanks {
	/** By the member's id. Members with the same rank go together. */
	ranks: Map<string, number>;
	/** Of different ranks. */
	count: number;
}

const origin: Triple = [0, 0, 0];

function restPlace(thing: Thing): Triple {
	const { position = origin } = thing;
	if (!isGroup(thing) || thing.pivot === undefined) {
		return position;
	}
	const { pivot } = thing;
	return [position[0] + pivot[0], position[1] + pivot[1], position[2] + pivot[2]];
}

function distanceRanks(places: Triple[], [x, y, z]: Triple): number[] {
	const distances = places.map((place) => Math.hypot(place[0] - x, place[1] - y, place[2] - z));
	const nearestFirst = distances.map((_, index) => index);
	nearestFirst.sort((first, second) => distances[first] - distances[second]);
	const ranks = Array<number>(places.length).fill(0);
	let rank = 0;
	let begin = distances[nearestFirst[0]];
	for (const index of nearestFirst) {
		if (distances[index] - begin > sameDistance) {
			rank++;
			begin = distances[index];
		}
		ranks[index] = rank;
	}
	return ranks;
}

/** Fisher and Yates' shuffle with a simple generator, so that it is the same in every language. */
function shuffledRanks(count: number, seed: number): number[] {
	const order = Array.from({ length: count }, (_, index) => index);
	let state = seed;
	for (let last = count - 1; last > 0; last--) {
		state = (state * 1664525 + 1013904223) % stateCount;
		const chosen = Math.floor((state * (last + 1)) / stateCount);
		[order[last], order[chosen]] = [order[chosen], order[last]];
	}
	const ranks = Array<number>(count).fill(0);
	order.forEach((member, rank) => (ranks[member] = rank));
	return ranks;
}

function ranksOf(
	order: MemberOrder,
	ids: string[],
	{ pivot = origin, seed = 0 }: ElementGroup,
	things: Map<string, Thing>
): number[] {
	if (order === 'middle') {
		return ids.map((_, index) => Math.floor(Math.abs(index - (ids.length - 1) / 2)));
	}
	if (order === 'distance') {
		return distanceRanks(
			ids.map((id) => restPlace(things.get(id) as Thing)),
			pivot
		);
	}
	if (order === 'random') {
		return shuffledRanks(ids.length, seed);
	}
	return ids.map((_, index) => index);
}

/** `things` holds at least the members. One that is listed several times goes where it is listed first. */
export function memberRanks(group: ElementGroup, things: Map<string, Thing>): MemberRanks {
	const ids = [...new Set(group.members.map(memberId))];
	const { order = 'listed' } = group;
	const ranks = ranksOf(order, ids, group, things);
	const highest = ranks.reduce((most, rank) => Math.max(most, rank), 0);
	return { ranks: new Map(ids.map((id, index) => [id, ranks[index]])), count: highest + 1 };
}
