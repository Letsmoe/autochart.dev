/** What the page of an account shows about its use of the site, for viewers with the right to statistics. */
import { services } from '#lib/server/app.ts';
import { may, type SessionUser } from '#lib/server/auth/guards.ts';
import { readAccountStatistics } from './accountStatistics';
import { readActivityDays, readTimeline, readTotals } from './activityReads';

/** `page` is that of the timeline, counted from 0. */
export async function accountActivity(viewer: SessionUser, accountId: string, page: number) {
	if (!may(viewer, 'statistics')) return undefined;
	const { surreal, activity } = services();
	const [statistics, totals, days, timeline, hasObjected] = await Promise.all([
		readAccountStatistics(surreal, accountId),
		readTotals(surreal, accountId),
		readActivityDays(surreal, new Date(), accountId),
		readTimeline(surreal, accountId, page),
		activity.hasObjected(accountId)
	]);
	return { page, statistics, totals, days, timeline, hasObjected };
}
