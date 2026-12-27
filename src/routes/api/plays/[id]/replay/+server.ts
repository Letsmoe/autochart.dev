import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import type { RequestHandler } from './$types';

/** The recording of a play on a leaderboard, for everybody; the format is in `docs/rankings.md`. */
export const GET: RequestHandler = ({ locals, params }) => {
	const refusal = tooManyRequests(locals.clientAddress);
	if (refusal) return refusal;
	return answer(async () => {
		const content = await services().rankings.replayOf(params.id);
		// Not kept anywhere, since players can take their agreement back
		return fileResponse(content, 'application/octet-stream', { 'Cache-Control': 'no-store' });
	});
};
