import { requirePageUser } from '#lib/server/auth/guards.ts';
import { saberLicence } from '#lib/shared/saberLicence.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requirePageUser(locals, url);
	return { saberLicence };
};
