import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** The mod checks the signature in the first line, so the text goes out as it was published. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		const refusal = tooManyRequests(locals.clientAddress);
		if (refusal) return refusal;
		const announcement = await services().modReleases.announcement();
		if (announcement === undefined) throw new RequestError(404, 'There is no update.');
		return new Response(announcement, {
			headers: {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'public, max-age=60'
			}
		});
	});
