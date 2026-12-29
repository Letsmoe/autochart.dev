import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { limitChanges } from '#lib/server/sharing/sharingLimit.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		limitChanges(user);
		await services().sharedLevels.addFriend(user, params.id, params.userId);
		return new Response(null, { status: 204 });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().sharedLevels.removeMember(user, params.id, params.userId);
		return new Response(null, { status: 204 });
	});
