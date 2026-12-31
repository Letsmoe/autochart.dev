/** Friends as pages and the server agree on them. */

export const friendLimits = { friends: 500, openRequests: 50 };

export interface Person {
	id: string;
	name: string;
}

export interface FriendLists {
	friends: Person[];
	received: Person[];
	sent: Person[];
	blocked: Person[];
}

export interface Suggestion extends Person {
	/** Such as "Similar level of play". */
	reason: string;
}

/** Linked by a player so that friends can write to them there. */
export interface DiscordAccount {
	id: string;
	username: string;
}

/** A friend's best on a difficulty, next to one's own. */
export interface FriendScore {
	levelId: string;
	title: string;
	/** Empty for a level without a cover. */
	coverAddress: string;
	difficulty: string;
	/** 0 to 1. */
	accuracy: number;
	/** Missing without a play of one's own on the leaderboard. */
	ownAccuracy?: number;
	beatsYou: boolean;
}

export type Relation = 'none' | 'sent' | 'received' | 'friends' | 'blocked';

export const friendActions = [
	'request',
	'accept',
	'refuse',
	'cancel',
	'remove',
	'block',
	'unblock'
] as const;
export type FriendAction = (typeof friendActions)[number];
