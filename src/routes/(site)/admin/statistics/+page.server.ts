import {
	readActiveAccounts,
	readActivityDays,
	readBusyAccounts,
	readPublishingShare,
	readReturningAccounts
} from '#lib/server/activity/activityReads.ts';
import { services } from '#lib/server/app.ts';
import { requireActivityReader } from '#lib/server/rankings/rankingGuards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireActivityReader(locals);
	const { surreal } = services();
	const now = new Date();
	const [active, returning, publishing, days, busy] = await Promise.all([
		readActiveAccounts(surreal, now),
		readReturningAccounts(surreal, now),
		readPublishingShare(surreal),
		readActivityDays(surreal, now),
		readBusyAccounts(surreal, now)
	]);
	return { active, returning, publishing, days, busy };
};
