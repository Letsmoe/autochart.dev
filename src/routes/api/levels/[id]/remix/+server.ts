import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { remixes, limits } = services();
		if (!limits.progressSongs.allow(user.id)) {
			throw new RequestError(429, 'Too many remixes. Try again in an hour.');
		}
		const progressId = await remixes.start(user, params.id);
		return json({ progressId }, { status: 201 });
	});
