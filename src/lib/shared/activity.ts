/** The actions of the activity log, as admins read them. */
export const activityActions = {
	signedIn: 'Signed in',
	levelGenerated: 'Generated a level',
	levelOpened: 'Opened a level in the editor',
	levelExported: 'Exported a level',
	levelPublished: 'Published a level',
	levelDownloaded: 'Downloaded a level',
	levelRated: 'Rated a level',
	levelCommented: 'Commented on a level',
	sabersPublished: 'Published a saber or shape',
	headsetLinked: 'Linked a headset',
	songsSynced: 'Synced songs with a headset',
	levelsSynced: 'Synced levels with a headset',
	levelPlayed: 'Played a level'
} as const;
export type ActivityAction = keyof typeof activityActions;

/** What only the browser knows; everything else is recorded by the server itself. */
export const browserActions = ['levelGenerated', 'levelOpened', 'levelExported'] as const;
export type BrowserAction = (typeof browserActions)[number];

export interface ActivitySubject {
	kind: 'level' | 'saber' | 'shape';
	id: string;
}

export interface ActivityEntry {
	action: ActivityAction;
	/** ISO 8601 */
	at: string;
	subject?: ActivitySubject & {
		/** Missing when it does not exist any more. */
		title?: string;
	};
}

export interface ActivityTimeline {
	entries: ActivityEntry[];
	hasMore: boolean;
}

export type ActivityTotals = Partial<Record<ActivityAction, number>>;

export interface ActiveAccounts {
	day: number;
	week: number;
	month: number;
}

export interface ReturningAccounts {
	/** Active in the seven days before the last seven. */
	before: number;
	/** Of those, active in the last seven as well. */
	returned: number;
}

export interface DayCount {
	/** `YYYY-MM-DD`, in UTC. */
	day: string;
	count: number;
}

/** One of the accounts that did the most in the last 30 days. */
export interface BusyAccount {
	id: string;
	name: string;
	count: number;
	/** ISO 8601 */
	lastActiveAt: string;
}

/** What is stored about an account besides its activity log. Dates in ISO 8601. */
export interface AccountStatistics {
	levels: {
		total: number;
		public: number;
		unfinished: number;
		downloads: number;
		thumbsUp: number;
		thumbsDown: number;
	};
	given: { ratings: number; comments: number };
	headsets: { count: number; lastSeenAt?: string };
	plays: { total: number; flagged: number; lastAt?: string };
	/** Missing without the player's agreement. */
	ranking?: { groove: number; countingPlays: number };
	isExcluded: boolean;
	storedBytes: { levels: number; unfinished: number; headsetSongs: number; recordings: number };
}

export interface PublishingShare {
	/** Accounts that generated a level in the last 90 days. */
	generated: number;
	/** Of those, the ones that published a level afterwards. */
	published: number;
}
