import { readActivity } from '#lib/server/admin/activity.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

const activitiesShown = 300;

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	return { activities: await readActivity(services().surreal, activitiesShown) };
};
