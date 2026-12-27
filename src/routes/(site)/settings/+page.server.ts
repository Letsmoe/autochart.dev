import { services } from '#lib/server/app.ts';
import { hasPassword } from '#lib/server/auth/accounts.ts';
import { requireConfirmedUser, requirePageUser } from '#lib/server/auth/guards.ts';
import { findProfile } from '#lib/server/profiles/profileRecords.ts';
import { strikesView } from '#lib/server/takedowns/strikesView.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { id, name, email } = requirePageUser(locals, url);
	const { featuredOptOut } = await findProfile(services().surreal, id);
	return {
		mayBeFeatured: !featuredOptOut,
		account: { id, name, email, hasPassword: await hasPassword(services().surreal, id) },
		strikes: await strikesView(id),
		isNew: url.searchParams.has('welcome')
	};
};

export const actions: Actions = {
	featured: async ({ locals, request }) => {
		const user = requireConfirmedUser(locals);
		const form = await request.formData();
		await services().profiles.setFeaturedOptOut(user.id, !form.has('mayBeFeatured'));
		return { savedFeatured: true };
	}
};
