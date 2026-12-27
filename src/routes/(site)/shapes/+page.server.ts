import { findModels } from '#lib/server/sabers/saberRequests.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) =>
	findModels(locals, url.searchParams, 'shape');
