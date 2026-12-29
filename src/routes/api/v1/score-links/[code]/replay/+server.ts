import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { viewerOfRequest } from '#lib/server/headsets/optionalHeadset.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

/** For the mod: the recording of the play of a link, also when its player has played better since. */
export const GET: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const viewerId = await viewerOfRequest(locals, request);
		const content = await services().scoreLinks.replay(params.code, viewerId);
		// Not kept anywhere, since the link can be switched off
		return fileResponse(content, 'application/octet-stream', { 'Cache-Control': 'no-store' });
	});
