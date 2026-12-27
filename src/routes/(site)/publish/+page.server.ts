import { requirePageUser } from '#lib/server/auth/guards.ts';
import { loadOwnLevel } from '#lib/server/levels/levelPage.ts';
import type { PageServerLoad } from './$types';

/** `?draft=` publishes a level in progress, `?level=` gives an own level a new version. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	return {
		progressId: url.searchParams.get('draft') || '',
		published: await loadOwnLevel(user, url.searchParams.get('level') || '')
	};
};
