import { error } from '@sveltejs/kit';
import { readAccountStatistics } from '#lib/server/activity/accountStatistics.ts';
import { readActivityDays, readTimeline, readTotals } from '#lib/server/activity/activityReads.ts';
import { findAdminAccount } from '#lib/server/admin/accounts.ts';
import { services } from '#lib/server/app.ts';
import { parsePage } from '#lib/server/moderation/reportQueue.ts';
import { requireActivityReader } from '#lib/server/rankings/rankingGuards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	requireActivityReader(locals);
	const { surreal, activity } = services();
	const account = await findAdminAccount(surreal, params.id);
	if (!account) error(404, 'There is no such account.');
	const page = parsePage(url.searchParams);
	const [statistics, totals, days, timeline, hasObjected] = await Promise.all([
		readAccountStatistics(surreal, account.id),
		readTotals(surreal, account.id),
		readActivityDays(surreal, new Date(), account.id),
		readTimeline(surreal, account.id, page),
		activity.hasObjected(account.id)
	]);
	return {
		account: { id: account.id, name: account.name, createdAt: account.createdAt },
		page,
		statistics,
		totals,
		days,
		timeline,
		hasObjected
	};
};
