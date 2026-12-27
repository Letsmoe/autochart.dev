import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { requireRankingModerator } from '#lib/server/rankings/rankingGuards.ts';
import type { RequestHandler } from './$types';

/** The recording of a play as the headset sent it; the format is in `docs/rankings.md`. */
export const GET: RequestHandler = ({ locals, params }) => {
	requireRankingModerator(locals);
	return answer(async () => {
		const content = await services().rankings.recordingOf(params.id);
		return fileResponse(content, 'application/octet-stream', {
			'Content-Disposition': 'attachment; filename="play.acrp"',
			'Cache-Control': 'private, no-store'
		});
	});
};
