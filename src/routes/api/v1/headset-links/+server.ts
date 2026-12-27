import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { linkMinutes } from '#lib/server/headsets/headsets.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

const pollSeconds = 4;

/** A headset wants to be linked. */
export const POST: RequestHandler = ({ locals }) =>
	answer(async () => {
		const { headsets, limits, settings } = services();
		if (!limits.headsetLinks.allow(locals.clientAddress)) {
			throw new RequestError(429, 'Too many codes in a short time.');
		}
		const { code, secret } = await headsets.startLink();
		return json(
			{
				code,
				secret,
				page: `${settings.origin}/headset`,
				expiresInSeconds: linkMinutes * 60,
				pollSeconds
			},
			{ status: 201 }
		);
	});
