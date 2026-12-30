/** An entry of the verification queue as the admin page shows it. Dates in ISO 8601. */
import type { PlayFlag } from './playFlags';
import type { Measures } from './playLimits';
import type { VerificationReason, VerificationState } from './rankingRules';

interface ChartName {
	/** Of the version that is looked at. */
	chartId: string;
	levelId: string;
	/** Empty without a cover. */
	coverAddress: string;
	title: string;
	difficulty: string;
	characteristic: string;
}

export interface VerificationChart extends ChartName {
	authorName: string;
	versionNumber: number;
	stars: number;
	noteCount: number;
	playedSeconds: number;
	playerCount: number;
	best: { playerName: string; accuracy: number }[];
}

/** How a play is laid over the one it resembles most. */
export interface PlayAlignment {
	/** How much later the play is. */
	seconds: number;
	/** Whether the hands are swapped. */
	isMirrored: boolean;
	/** Metres from the play to the other one: x, y, z. */
	shift: [number, number, number];
}

/** The play of somebody else that a play is nearly a copy of. */
export interface SimilarPlay {
	playId: string;
	playerName: string;
	hasRecording: boolean;
	alignment: PlayAlignment;
}

export interface VerificationPlay extends ChartName {
	id: string;
	playerId: string;
	playerName: string;
	isPlayerExcluded: boolean;
	stars: number;
	score: number;
	accuracy: number;
	missCount: number;
	groove: number;
	flags: PlayFlag[];
	/** The numbers the checks worked out. */
	measures: Measures;
	similar?: SimilarPlay;
	hasRecording: boolean;
	receivedAt: string;
	/** What players wrote who reported it. */
	reports: string[];
	/** Of all plays the site has of this player. */
	playCount: number;
	/** Over the plays that count, from 0 to 1. */
	averageAccuracy?: number;
	/** Of the player's newest other plays, to compare with. */
	otherMeasures: Measures[];
	others: {
		title: string;
		difficulty: string;
		accuracy: number;
		groove: number;
		flags: PlayFlag[];
		receivedAt: string;
	}[];
}

interface EntryState {
	id: string;
	reasons: VerificationReason[];
	state: VerificationState;
	createdAt: string;
	decidedBy?: string;
	decidedAt?: string;
	note?: string;
}

export type VerificationEntry = EntryState &
	({ kind: 'chart'; chart: VerificationChart } | { kind: 'play'; play: VerificationPlay });

export interface VerificationPage {
	/** Missing when nothing is there, or when what it was about is deleted. */
	entry?: VerificationEntry;
	/** Counted from 0; each has one entry. */
	page: number;
	total: number;
}
