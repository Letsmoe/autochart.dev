import { findAnyLevels } from '#lib/server/admin/levels.ts';
import { services } from '#lib/server/app.ts';
import { requireAdmin } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAdmin(locals);
	const search = url.searchParams.get('search') || '';
	return { search, levels: await findAnyLevels(services().surreal, search) };
};
