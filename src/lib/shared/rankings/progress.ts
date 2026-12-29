/** What a player sees of their own progress. */

export const progressRanges = [
	{ id: '4weeks', label: '4 weeks', weeks: 4 },
	{ id: '3months', label: '3 months', weeks: 13 },
	{ id: 'all', label: 'Everything', weeks: undefined }
] as const;

export type ProgressRange = (typeof progressRanges)[number]['id'];

/** Fewer plays than this, over all time, show no charts. */
export const minimumPlaysShown = 5;

export function progressRangeOf(value: string | null): ProgressRange {
	const known = progressRanges.find(({ id }) => id === value);
	if (!known) return '3months';
	return known.id;
}

/** A week without plays has only its date and a count of 0. */
export interface ProgressWeek {
	/** The Monday, as YYYY-MM-DD in UTC. */
	weekStart: string;
	playCount: number;
	accuracy?: number;
	stars?: number;
	notesPerSecond?: number;
	leftAccuracy?: number;
	rightAccuracy?: number;
}

export interface ProgressReport {
	/** Of all time, not only of the range. */
	playCount: number;
	/** Oldest first; empty if the range has no plays. */
	weeks: ProgressWeek[];
	improvements: string[];
}
