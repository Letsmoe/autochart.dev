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
