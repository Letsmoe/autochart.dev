import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { requireRankingModerator } from '#lib/server/rankings/rankingGuards.ts';
import type { RequestHandler } from './$types';

/** The zip of the version that waits for a decision, or that a play was on. */
export const GET: RequestHandler = ({ locals, params }) => {
	requireRankingModerator(locals);
	return answer(async () => {
		const content = await services().rankings.archiveOf(params.id);
		return fileResponse(content, 'application/zip', { 'Cache-Control': 'private, no-store' });
	});
};
