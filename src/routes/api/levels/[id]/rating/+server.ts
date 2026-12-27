import { answer, readJson } from '#lib/server/apiResponse.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { applyRating } from '#lib/server/levels/rateRequest.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { rating } = await readJson(request);
		await applyRating(user, params.id, rating);
		return new Response(null, { status: 204 });
	});
