/** Every threshold of the rankings, explained in `docs/rankings.md`. */

export const rankedChart = {
	shortestSeconds: 45,
	fewestNotes: 50,
	/** Different players other than the author. */
	fewestPlayers: 3
};

/** When a person has to look at a chart before it gives groove. */
export const chartVerification = {
	stars: 8,
	mostPlayedCharts: 50,
	mostPlayedFewestPlayers: 10,
	/** A new star version moving a decided chart by more than this brings it back. */
	starsMoved: 1
};

/** When a person has to look at a play before it gives groove. */
export const playVerification = {
	placesOfChart: 3,
	bestPlayGroove: 200,
	placesOfSite: 20
};

export const recordingRules = {
	bestPlaysKept: 30,
	placesKept: 10,
	/** Of best plays that belong to neither, so that a report can still be looked into. */
	surplusDaysKept: 7,
	/** Of removed plays since the decision, and of those of excluded players. */
	removedDaysKept: 30
};

export const verificationStates = ['waiting', 'postponed', 'confirmed', 'rejected'] as const;
export type VerificationState = (typeof verificationStates)[number];
export const verificationKinds = ['chart', 'play'] as const;
export type VerificationKind = (typeof verificationKinds)[number];

export const verificationReasons = {
	manyStars: 'Gives many points',
	mostPlayed: 'Among the most played',
	starsMoved: 'Its stars changed',
	topOfChart: 'Top of its leaderboard',
	bestOfPlayer: "The player's best play",
	topOfSite: 'Top of the site',
	flagged: 'Flagged by the checks',
	reported: 'Reported by a player'
} as const;
export type VerificationReason = keyof typeof verificationReasons;
