import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Follows or stops following the mapper in the address. Answers with how it then stands. */
function change(
	locals: App.Locals,
	mapperId: string,
	action: 'follow' | 'unfollow'
): Promise<Response> {
	return answer(async () => {
		const user = requireConfirmedUser(locals);
		const { follows, limits } = services();
		if (!limits.follows.allow(user.id)) {
			throw new RequestError(429, 'That was a lot at once. Try again in an hour.');
		}
		await follows[action](user.id, mapperId);
		return json(await follows.state(mapperId, user.id));
	});
}

export const PUT: RequestHandler = ({ locals, params }) => change(locals, params.id, 'follow');

export const DELETE: RequestHandler = ({ locals, params }) => change(locals, params.id, 'unfollow');
