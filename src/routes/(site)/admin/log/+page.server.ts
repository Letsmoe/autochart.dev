import { readActivity } from '#lib/server/admin/activity.ts';
import { services } from '#lib/server/app.ts';
import { may, requirePermission } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

const activitiesShown = 300;

export const load: PageServerLoad = async ({ locals }) => {
	const viewer = requirePermission(locals, 'log');
	const showsNoticeTexts = may(viewer, 'takedowns');
	const { surreal } = services();
	return { activities: await readActivity(surreal, activitiesShown, { showsNoticeTexts }) };
};
