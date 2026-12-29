import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Adds a shared pattern to the visitor's own. */
export const POST: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { patterns, limits } = services();
		if (!limits.patterns.allow(user.id)) {
			throw new RequestError(429, 'Too many patterns at once. Try again in an hour.');
		}
		return json({ pattern: await patterns.adopt(user, params.id) }, { status: 201 });
	});
