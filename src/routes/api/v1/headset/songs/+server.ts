import { answer } from '#lib/server/apiResponse.ts';
import { addHeadsetSong, requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** A song from the headset is saved to the account. */
export const POST: RequestHandler = ({ locals, request, url }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		return addHeadsetSong(owner.id, request, url);
	});
