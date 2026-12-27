/** An entry of the verification queue as the admin page shows it. Dates in ISO 8601. */
import type { PlayFlag } from './playFlags';
import type { VerificationReason, VerificationState } from './rankingRules';

interface ChartName {
	levelId: string;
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
	measures: Record<string, number>;
	hasRecording: boolean;
	receivedAt: string;
	/** What players wrote who reported it. */
	reports: string[];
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
	entries: VerificationEntry[];
	hasMore: boolean;
}
