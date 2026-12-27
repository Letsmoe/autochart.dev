import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	return { levels: await listLevelsOfOwner(services().surreal, user.id, false) };
};
