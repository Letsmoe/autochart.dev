import { services } from '#lib/server/app.ts';
import { hasPassword } from '#lib/server/auth/accounts.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { strikesView } from '#lib/server/takedowns/strikesView.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { id, name, email } = requirePageUser(locals, url);
	return {
		account: { id, name, email, hasPassword: await hasPassword(services().surreal, id) },
		strikes: await strikesView(id),
		isNew: url.searchParams.has('welcome')
	};
};
