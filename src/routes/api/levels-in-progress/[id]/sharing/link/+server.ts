import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { limitChanges } from '#lib/server/sharing/sharingLimit.ts';
import type { RequestHandler } from './$types';

/** A new link, which replaces the one before. */
export const POST: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		limitChanges(user);
		return json({ inviteToken: await services().sharedLevels.renewLink(user, params.id) });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().sharedLevels.revokeLink(user, params.id);
		return new Response(null, { status: 204 });
	});
