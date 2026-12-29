import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	return { mappers: await services().follows.list(user.id) };
};
