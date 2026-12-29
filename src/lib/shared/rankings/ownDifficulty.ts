/** Which stars somebody manages well, worked out from their own plays. */

export interface DifficultyPlay {
	/** Plays of one chart count once. */
	chartId: string;
	stars: number;
	accuracy: number;
	missCount: number;
	noteCount: number;
	playedAt: Date;
}

export type Skill = { isKnown: true; stars: number } | { isKnown: false; playsNeeded: number };

export type Fit = 'easy' | 'right' | 'hard';

export const fitLabels: Record<Fit, string> = {
	easy: 'Easy for you',
	right: 'Right for you',
	hard: 'Hard for you'
};

export const difficultyRules = {
	/** Different charts needed before anything is said. */
	fewestCharts: 5,
	oldestDays: 365,
	/** After this time a play weighs half as much. */
	halfLifeDays: 60,
	/** At this accuracy a play counts at the stars of its chart. */
	steadyAccuracy: 0.9,
	/** Misses up to this share of the notes cost nothing. */
	freeMissShare: 0.02,
	/** The share of the weight that lies at or below the result, so that warm-ups do not pull it down. */
	quantile: 0.7,
	/** Stars below and above the result that are still right. */
	comfortableBelow: 1,
	stepAbove: 0.75
};

const day = 86_400_000;

function clamp(value: number, lowest: number, highest: number): number {
	return Math.min(highest, Math.max(lowest, value));
}

/** The stars a single play speaks for: its chart's, moved by how cleanly it went. */
export function starsManaged(play: DifficultyPlay): number {
	const { steadyAccuracy, freeMissShare } = difficultyRules;
	const accuracyShift = clamp((play.accuracy - steadyAccuracy) * 10, -2, 0.75);
	const missShare = play.missCount / Math.max(1, play.noteCount);
	const missShift = clamp((missShare - freeMissShare) * 10, 0, 1);
	return Math.max(0, play.stars + accuracyShift - missShift);
}

interface WeightedStars {
	stars: number;
	weight: number;
}

function weighted(play: DifficultyPlay, now: Date): WeightedStars {
	const ageDays = Math.max(0, now.getTime() - play.playedAt.getTime()) / day;
	const weight = 0.5 ** (ageDays / difficultyRules.halfLifeDays);
	return { stars: starsManaged(play), weight };
}

/** The best recent play of each chart. */
function bestOfCharts(plays: DifficultyPlay[], now: Date): WeightedStars[] {
	const oldest = now.getTime() - difficultyRules.oldestDays * day;
	const best = new Map<string, WeightedStars>();
	for (const play of plays) {
		if (play.playedAt.getTime() < oldest) continue;
		const candidate = weighted(play, now);
		const known = best.get(play.chartId);
		if (known && known.stars * known.weight >= candidate.stars * candidate.weight) continue;
		best.set(play.chartId, candidate);
	}
	return [...best.values()];
}

function weightedQuantile(values: WeightedStars[], quantile: number): number {
	const sorted = [...values].sort((first, second) => first.stars - second.stars);
	const total = sorted.reduce((sum, { weight }) => sum + weight, 0);
	let reached = 0;
	for (const { stars, weight } of sorted) {
		reached += weight;
		if (reached >= total * quantile) return stars;
	}
	return sorted[sorted.length - 1].stars;
}

export function skillOf(plays: DifficultyPlay[], now: Date): Skill {
	const charts = bestOfCharts(plays, now);
	const playsNeeded = difficultyRules.fewestCharts - charts.length;
	if (playsNeeded > 0) return { isKnown: false, playsNeeded };
	return { isKnown: true, stars: weightedQuantile(charts, difficultyRules.quantile) };
}

export function fitOf(stars: number, skillStars: number): Fit {
	if (stars < skillStars - difficultyRules.comfortableBelow) return 'easy';
	if (stars > skillStars + difficultyRules.stepAbove) return 'hard';
	return 'right';
}

/** The key under which a level's difficulty is looked up. */
export function difficultyKey({ characteristic, name }: { characteristic: string; name: string }) {
	return `${characteristic}/${name}`;
}
