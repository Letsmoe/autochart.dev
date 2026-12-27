import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { friendActions } from '#lib/shared/friends.ts';
import type { RequestHandler } from './$types';

/** What to do about the player in the address. Answers with how the two then stand. */
export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { action: name } = await readJson(request);
		const action = friendActions.find((known) => known === name);
		if (!action) throw new RequestError(400, 'There is no such action.');
		const { friends, limits } = services();
		let limiter = limits.friendChanges;
		if (action === 'request') limiter = limits.friendRequests;
		if (!limiter.allow(user.id)) {
			throw new RequestError(429, 'That was a lot at once. Try again in an hour.');
		}
		await friends[action](user.id, params.id);
		return json({ relation: await friends.relation(user.id, params.id) });
	});
