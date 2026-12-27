import { listTeam } from '#lib/server/admin/team.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	return { team: await listTeam(services().surreal) };
};
