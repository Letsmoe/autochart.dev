import { findModels } from '#lib/server/sabers/saberRequests.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { found, ...others } = await findModels(locals, url.searchParams, 'saber');
	return { sabers: found, ...others };
};
