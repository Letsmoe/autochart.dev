import { services } from '#lib/server/app.ts';
import { requireConfirmedUser, requirePageUser } from '#lib/server/auth/guards.ts';
import { handled } from '#lib/server/formAction.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { formText } from '#lib/shared/formText.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { headsets, headsetSongs } = services();
	return {
		headsets: await headsets.list(user.id),
		songs: await headsetSongs.list(user.id)
	};
};

export const actions: Actions = {
	link: ({ locals, request }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			const { headsets, limits } = services();
			if (!limits.headsetCodes.allow(user.id)) {
				throw new RequestError(429, 'Too many codes. Try again in an hour.');
			}
			await headsets.approve(user.id, formText(await request.formData(), 'code'));
			return { linked: true };
		}),
	unlink: ({ locals, request }) =>
		handled(async () => {
			const user = requireConfirmedUser(locals);
			await services().headsets.unlink(user.id, formText(await request.formData(), 'id'));
			return { linked: false };
		})
};
