import { answer } from '#lib/server/apiResponse.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { addHeadsetSong } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** A song is uploaded on the site, for the account's headsets. */
export const POST: RequestHandler = ({ locals, request, url }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		return addHeadsetSong(user.id, request, url);
	});
