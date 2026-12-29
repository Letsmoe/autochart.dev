import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { assertSameOrigin } from '#lib/server/sharing/liveRequest.ts';
import { songResponse } from '#lib/server/sharing/songCache.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const { openLevels, settings, limits } = services();
		assertSameOrigin(request, settings.origin);
		const level = await openLevels.watched(params.id, locals.user);
		if (!limits.watchedSongs.allow(locals.clientAddress)) {
			throw new RequestError(429, 'Too many songs in a short time.');
		}
		return songResponse(await openLevels.song(level));
	});
