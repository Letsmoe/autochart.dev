/** What visitors tell about the site, which becomes an issue on GitHub. */

export const feedbackKinds = {
	suggestion: 'Suggestion',
	problem: 'Problem'
} as const;

export type FeedbackKind = keyof typeof feedbackKinds;

export const feedbackLimits = { shortestTitle: 5, titleLength: 100, detailsLength: 4000 };

export const feedbackStates = {
	open: 'Open',
	planned: 'Planned',
	done: 'Done'
} as const;

export interface FeedbackEntry {
	number: number;
	title: string;
	kind: FeedbackKind;
	state: keyof typeof feedbackStates;
	/** The issue's page. */
	address: string;
	createdAt: string;
}
