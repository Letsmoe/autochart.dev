/** Difficulties that an earlier version of this site stored as they were in memory. */
import { emptyBeatmap, type Difficulty } from './model';
import { withEarlierTurns } from './rotationFormats';

/** With every list that a beatmap has today. */
export function withAllLists(difficulty: Difficulty): Difficulty {
	const recovered = withEarlierTurns(difficulty);
	return { ...recovered, beatmap: { ...emptyBeatmap(), ...recovered.beatmap } };
}
