import { countOpenWork } from '#lib/server/admin/overview.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import type { LayoutServerLoad } from './$types';

/** Pages check for an admin themselves too: a layout's check does not guard their data. */
export const load: LayoutServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	return { openWork: await countOpenWork(services().surreal) };
};
