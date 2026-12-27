import { findAnyLevels } from '#lib/server/admin/levels.ts';
import { services } from '#lib/server/app.ts';
import { requirePermission } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requirePermission(locals, 'levels');
	const search = url.searchParams.get('search') || '';
	return { search, levels: await findAnyLevels(services().surreal, search) };
};
