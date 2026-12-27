import { services } from '#lib/server/app.ts';
import { requireConfirmedUser, requirePageUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { listLevelsOfOwner } from '#lib/server/levels/levelRecords.ts';
import { parseProfile } from '#lib/server/profiles/profileInput.ts';
import { shownProfile } from '#lib/server/profiles/profilePage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { id, name } = requirePageUser(locals, url);
	const { surreal } = services();
	return {
		account: { id, name },
		profile: await shownProfile(surreal, id),
		ownLevels: await listLevelsOfOwner(surreal, id, true)
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const user = requireConfirmedUser(locals);
		const form = await request.formData();
		return handled(async () => {
			await services().profiles.save(user.id, parseProfile(form));
			return { saved: true };
		});
	}
};
