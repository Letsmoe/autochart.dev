import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { limitChanges } from '#lib/server/sharing/sharingLimit.ts';
import type { RequestHandler } from './$types';

/** Accepts an invitation. */
export const POST: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		limitChanges(user);
		return json({ id: await services().sharedLevels.join(user, params.token) });
	});
