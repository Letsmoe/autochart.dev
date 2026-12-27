import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { friends, suggestions } = services();
	return { lists: await friends.lists(user.id), suggested: await suggestions.suggest(user.id) };
};
