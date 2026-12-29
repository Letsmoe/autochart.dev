import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** The song goes back to the account it came from, and to those its owner has invited to the level. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { levelsInProgress, sharedLevels } = services();
		const { ownerId } = await sharedLevels.access(user, params.id);
		const song = await levelsInProgress.song({ id: ownerId }, params.id);
		return fileResponse(song, 'audio/ogg', { 'Cache-Control': 'private, no-store' });
	});

/** The body is the song file. */
export const PUT: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { levelsInProgress, openLevels, limits } = services();
		if (!limits.progressSongs.allow(user.id)) {
			throw new RequestError(429, 'Too many songs in a short time.');
		}
		const song = new Uint8Array(await request.arrayBuffer());
		await levelsInProgress.keepSong(user, params.id, song);
		await openLevels.closeForbidden();
		return new Response(null, { status: 204 });
	});
