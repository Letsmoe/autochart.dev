import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Makes the link of one of one's own plays, or gives the one there is. */
export const POST: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { scoreLinks, limits } = services();
		if (!limits.scoreLinks.allow(user.id)) {
			throw new RequestError(429, 'That was a lot of links. Try again in an hour.');
		}
		return json({ code: await scoreLinks.create(user.id, params.id) });
	});
