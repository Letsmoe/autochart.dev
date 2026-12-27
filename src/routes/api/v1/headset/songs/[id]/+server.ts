import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

/** The song goes back to the account it came from and to nobody else. */
export const GET: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { headsetSongs, activity } = services();
		const { content } = await headsetSongs.file(owner.id, params.id);
		activity.recordHourly(owner.id, 'songsSynced');
		return fileResponse(content, 'application/octet-stream', {
			'Cache-Control': 'private, no-store'
		});
	});
