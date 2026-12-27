import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { findChartBoard } from '#lib/server/rankings/boardRequest.ts';
import type { RequestHandler } from './$types';

/** For the level's page. */
export const GET: RequestHandler = ({ locals, params, url }) =>
	answer(async () => {
		const board = await findChartBoard(params.id, url.searchParams, locals.user?.id);
		return json(board, { headers: { 'Cache-Control': 'private, no-store' } });
	});
