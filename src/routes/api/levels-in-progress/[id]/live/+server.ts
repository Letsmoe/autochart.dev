import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { assertSameOrigin, readClient, readLiveMessage } from '#lib/server/sharing/liveRequest.ts';
import { liveLimits } from '#lib/shared/liveEditing.ts';
import type { RequestHandler } from './$types';

/** Everything that others do to the level, for as long as the browser listens. */
export const GET: RequestHandler = ({ locals, params, request, url }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, openLevels, liveConnections, settings } = services();
		assertSameOrigin(request, settings.origin);
		await sharedLevels.access(user, params.id);
		const client = readClient(url.searchParams.get('client'));
		const revision = Number(url.searchParams.get('revision'));
		if (!Number.isInteger(revision)) throw new RequestError(400, 'That is no revision.');
		const blocked = await openLevels.blockedFor(user);
		return liveConnections.open(user, params.id, { client, revision, blocked });
	});

export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, settings, limits } = services();
		assertSameOrigin(request, settings.origin);
		const isJson = request.headers.get('content-type')?.startsWith('application/json');
		const bytes = Number(request.headers.get('content-length'));
		if (!isJson || !(bytes > 0)) throw new RequestError(400, 'Send JSON with its length.');
		if (bytes > liveLimits.messageBytes) {
			throw new RequestError(413, 'This change is too large to be shared.');
		}
		const now = Date.now();
		const isAllowed =
			limits.liveMessages.allow(user.id, now) && limits.liveBytes.allow(user.id, now, bytes);
		if (!isAllowed) throw new RequestError(429, 'Too many changes in a short time.');
		await sharedLevels.access(user, params.id);
		const message = readLiveMessage(await readJson(request));
		const room = await sharedLevels.rooms.open(params.id);
		if (message.changes) await room.submit(user.id, message.client, message.changes);
		if (message.presence) room.showPresence(message.client, user.id, message.presence);
		return new Response(null, { status: 204 });
	});
