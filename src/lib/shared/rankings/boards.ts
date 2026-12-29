/** Leaderboards as pages and the mod get them. */

export const boardScopes = ['everyone', 'friends', 'country'] as const;
export type BoardScope = (typeof boardScopes)[number];

export const placesPerPage = 25;

export interface ChartPlace {
	place: number;
	playId: string;
	playerId: string;
	playerName: string;
	country?: string;
	score: number;
	accuracy: number;
	missCount: number;
	groove: number;
	/** Whether everybody can watch it. */
	hasReplay: boolean;
	/** Waits for a person and gives no points until then. */
	isBeingChecked: boolean;
	/** ISO 8601 */
	receivedAt: string;
}

export interface ChartBoard {
	stars: number;
	playerCount: number;
	isRanked: boolean;
	isBeingChecked: boolean;
	places: ChartPlace[];
	/** The place of who asks, also when it is on another page. */
	own?: ChartPlace;
	hasMore: boolean;
}

export interface PlayerPlace {
	place: number;
	playerId: string;
	playerName: string;
	country?: string;
	/** Places gained since a week ago, negative for lost ones. Only known among everybody. */
	placeChange?: number;
	groove: number;
	/** Plays that give groove. */
	countingPlays: number;
	playCount: number;
	/** Over the counting plays, from 0 to 1. */
	averageAccuracy: number;
}

export interface PlayerBoard {
	places: PlayerPlace[];
	own?: PlayerPlace;
	hasMore: boolean;
}

/** Whom the mod offers to race on a difficulty. A friend is not among the others. */
export interface RaceChoices {
	friends: ChartPlace[];
	others: ChartPlace[];
	/** The best play of who asks. */
	own?: ChartPlace;
}
