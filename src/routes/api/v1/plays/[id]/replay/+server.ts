import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { viewerOfRequest } from '#lib/server/headsets/optionalHeadset.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

/** For the mod: the recording of a play to race. */
export const GET: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const viewerId = await viewerOfRequest(locals, request);
		const content = await services().rankings.raceReplayOf(params.id, viewerId);
		// Not kept anywhere, since players can take their agreement back
		return fileResponse(content, 'application/octet-stream', { 'Cache-Control': 'no-store' });
	});
