import { readActivity } from '#lib/server/admin/activity.ts';
import { readOverview } from '#lib/server/admin/overview.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

const activitiesShown = 6;

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	const { surreal } = services();
	return {
		overview: await readOverview(surreal, new Date()),
		activities: await readActivity(surreal, activitiesShown)
	};
};
