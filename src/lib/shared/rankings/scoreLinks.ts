/** Links with which a player dares others to beat one of their plays, as the browser and the server know them. */

export interface ScoreDare {
	code: string;
	playId: string;
	playerId: string;
	playerName: string;
	levelId: string;
	characteristic: string;
	difficulty: string;
	score: number;
	accuracy: number;
}

/** A play on the leaderboard that is better than the one of a link and came after it. */
export interface DareBeater {
	playerId: string;
	playerName: string;
	score: number;
	accuracy: number;
}

export interface OwnScoreLink {
	code: string;
	levelTitle: string;
	difficulty: string;
	score: number;
}

export const scoreLinkConsentText =
	'Everybody with this link can see this score and race its ghost: how your head and hands moved.';

export function scoreLinkPath(code: string): string {
	return `/beat/${code}`;
}
