/** Where the numbers of a play become unusual. The checks flag by them and the review page draws them. */
import type { PlayFlag } from './playFlags';

/** What the checks work out of a recording: metres, seconds, and shares from 0 to 1. */
export type Measures = Record<string, number>;

export const playLimits = {
	fewestCuts: 60,
	oddCuts: 5,
	oddCutShare: 0.08,
	timingSpread: 0.008,
	exactCuts: 0.006,
	fullSwingShare: 0.995,
	fullSwingAccuracy: 0.985,
	tipSpeed: 80,
	smoothJerk: 300,
	wildJerk: 40_000,
	headSpread: 0.005,
	/** Between the sabers of two plays, once they are laid over each other. */
	nearestPlay: 0.04
};

/** How many cuts may miss the way of the saber before that is unusual. */
export function mostOddCuts(cutCount: number): number {
	return Math.max(playLimits.oddCuts, cutCount * playLimits.oddCutShare);
}

export function flagsOf(measures: Measures, accuracy: number): PlayFlag[] {
	const hasManyCuts = measures.cutCount >= playLimits.fewestCuts;
	const isPerfect =
		measures.fullSwingShare > playLimits.fullSwingShare && accuracy > playLimits.fullSwingAccuracy;
	const isRaised: Partial<Record<PlayFlag, boolean>> = {
		oddCuts: measures.oddCuts > mostOddCuts(measures.cutCount),
		exactTiming: hasManyCuts && measures.timingSpread < playLimits.timingSpread,
		exactCuts: hasManyCuts && measures.meanCutDistance < playLimits.exactCuts,
		perfectSwings: hasManyCuts && isPerfect,
		fastSabers: measures.fastestTip > playLimits.tipSpeed,
		smoothMovement: measures.usualJerk < playLimits.smoothJerk,
		wildMovement: measures.usualJerk > playLimits.wildJerk,
		stillHead: measures.headSpread < playLimits.headSpread,
		resemblesOther: measures.nearestPlay < playLimits.nearestPlay
	};
	return (Object.keys(isRaised) as PlayFlag[]).filter((flag) => isRaised[flag]);
}
