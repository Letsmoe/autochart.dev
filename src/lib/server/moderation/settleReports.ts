/** Closes the open reports about something once it has been decided on or is gone. */
import { surql, type BoundQuery, type RecordId } from 'surrealdb';
import type { ReportKind, ReportOutcome } from '#lib/shared/catalogue.ts';

export interface Settlement {
	outcome: ReportOutcome;
	/** The moderator's name; none if the owner deleted what was reported. */
	decidedBy?: string;
}

export function settleReports(
	kind: ReportKind,
	subject: RecordId,
	{ outcome, decidedBy }: Settlement
): BoundQuery {
	if (kind === 'level') {
		return surql`UPDATE report SET status = 'resolved', resolvedAt = time::now(),
			outcome = ${outcome}, decidedBy = ${decidedBy} WHERE level = ${subject} AND status = 'open'`;
	}
	if (kind === 'openLevel') {
		return surql`UPDATE openLevelReport SET status = 'resolved', resolvedAt = time::now(),
			outcome = ${outcome}, decidedBy = ${decidedBy} WHERE openLevel = ${subject} AND status = 'open'`;
	}
	if (kind === 'profile') {
		return surql`UPDATE profileReport SET status = 'resolved', resolvedAt = time::now(),
			outcome = ${outcome}, decidedBy = ${decidedBy} WHERE account = ${subject} AND status = 'open'`;
	}
	if (kind === 'playlist') {
		return surql`UPDATE playlistReport SET status = 'resolved', resolvedAt = time::now(),
			outcome = ${outcome}, decidedBy = ${decidedBy} WHERE playlist = ${subject} AND status = 'open'`;
	}
	if (kind === 'pattern') {
		return surql`UPDATE patternReport SET status = 'resolved', resolvedAt = time::now(),
			outcome = ${outcome}, decidedBy = ${decidedBy} WHERE pattern = ${subject} AND status = 'open'`;
	}
	if (kind === 'stage') {
		return surql`UPDATE stageReport SET status = 'resolved', resolvedAt = time::now(),
			outcome = ${outcome}, decidedBy = ${decidedBy} WHERE stage = ${subject} AND status = 'open'`;
	}
	return surql`UPDATE saberReport SET status = 'resolved', resolvedAt = time::now(),
		outcome = ${outcome}, decidedBy = ${decidedBy} WHERE saber = ${subject} AND status = 'open'`;
}
