import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** The headset asks whether its code was entered: 202 while it was not. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const { headsets, limits } = services();
		if (!limits.modApi.allow(locals.clientAddress)) {
			throw new RequestError(429, 'Too many requests.');
		}
		const { secret } = await readJson(request);
		if (typeof secret !== 'string') throw new RequestError(400, 'The secret is missing.');
		const claimed = await headsets.claim(secret);
		if (!claimed) return json({}, { status: 202 });
		return json({ token: claimed.token, accountName: claimed.owner.name });
	});
