import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { scoreLinkPath } from '#lib/shared/rankings/scoreLinks.ts';
import type { RequestHandler } from './$types';

/** For the mod: makes the link of one of the account's plays. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { playId } = await readJson(request);
		if (typeof playId !== 'string') throw new RequestError(400, 'There is no such play.');
		const { scoreLinks, limits } = services();
		if (!limits.scoreLinks.allow(owner.id)) {
			throw new RequestError(429, 'That was a lot of links. Try again in an hour.');
		}
		const code = await scoreLinks.create(owner.id, playId);
		return json({ code, path: scoreLinkPath(code) });
	});
