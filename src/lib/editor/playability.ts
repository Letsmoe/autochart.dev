/** Hints for patterns that players cannot hit or can hardly see coming. */
import type { Beatmap, TempoMap } from '#lib/level/index.ts';
import { bombsInSwings, togetherInTime } from './hints/bothHands';
import { wholeChains } from './hints/chains';
import type { Hint } from './hints/hint';
import { JudgedLevel, type Check, type LevelFacts } from './hints/judgedLevel';
import { oneHand } from './hints/oneHand';
import { hiddenObjects, objectsAndWalls, sharedPlaces } from './hints/places';
import { quickDodges, roomToStand } from './hints/walls';
import {
	chainsAtTheStart,
	endOfLevel,
	enoughLights,
	lengthOfLevel,
	startOfLevel
} from './hints/wholeLevel';

/** A level with more of a kind has something the rule does not know. */
const mostOfRule = 40;

const checks: Check[] = [
	oneHand,
	togetherInTime,
	bombsInSwings,
	sharedPlaces,
	hiddenObjects,
	objectsAndWalls,
	roomToStand,
	quickDodges,
	wholeChains,
	startOfLevel,
	endOfLevel,
	lengthOfLevel,
	chainsAtTheStart,
	enoughLights
];

/** In time order. What depends on the song or the jump speed needs the facts. */
export function playabilityHints(beatmap: Beatmap, tempo: TempoMap, facts?: LevelFacts): Hint[] {
	const level = new JudgedLevel(beatmap, tempo, facts);
	const counts = new Map<string, number>();
	return checks
		.flatMap((check) => check(level))
		.sort((first, second) => first.beat - second.beat)
		.filter(({ rule }) => {
			const count = (counts.get(rule) || 0) + 1;
			counts.set(rule, count);
			return count <= mostOfRule;
		});
}
