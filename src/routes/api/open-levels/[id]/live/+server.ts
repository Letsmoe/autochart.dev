import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { assertSameOrigin } from '#lib/server/sharing/liveRequest.ts';
import type { RequestHandler } from './$types';

/** Everything that happens in a level others may watch, for as long as the browser listens. */
export const GET: RequestHandler = ({ locals, params, request, url }) =>
	answer(async () => {
		const { openLevels, viewerConnections, settings, limits } = services();
		assertSameOrigin(request, settings.origin);
		const { user, clientAddress: address } = locals;
		if (!limits.watching.allow(address)) {
			throw new RequestError(429, 'Too many attempts in a short time.');
		}
		const revision = Number(url.searchParams.get('revision'));
		if (!Number.isInteger(revision)) throw new RequestError(400, 'That is no revision.');
		const level = await openLevels.watched(params.id, user);
		const room = await openLevels.roomOf(level);
		const isStillOpen = async () => (await openLevels.find(params.id, user)) !== undefined;
		const blocked = await openLevels.blockedFor(user);
		return viewerConnections.open(room, { address, blocked, revision, isStillOpen });
	});
