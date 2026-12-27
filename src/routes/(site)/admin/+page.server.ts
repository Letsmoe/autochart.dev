import { readActivity, type Activity } from '#lib/server/admin/activity.ts';
import { overviewFor, readOverview } from '#lib/server/admin/overview.ts';
import { services } from '#lib/server/app.ts';
import { may, requireStaff, type SessionUser } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

const activitiesShown = 6;

async function lastDecisions(viewer: SessionUser): Promise<Activity[] | undefined> {
	if (!may(viewer, 'log')) return undefined;
	const showsNoticeTexts = may(viewer, 'takedowns');
	return readActivity(services().surreal, activitiesShown, { showsNoticeTexts });
}

export const load: PageServerLoad = async ({ locals }) => {
	const viewer = requireStaff(locals);
	return {
		overview: overviewFor(viewer, await readOverview(services().surreal, new Date())),
		activities: await lastDecisions(viewer)
	};
};
