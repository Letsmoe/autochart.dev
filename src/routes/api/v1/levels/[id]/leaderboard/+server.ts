import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { publicJson, tooManyRequests } from '#lib/server/levels/publicApiResponse.ts';
import { findChartBoard } from '#lib/server/rankings/boardRequest.ts';
import type { RequestHandler } from './$types';

/** For the mod. With the token of a headset it also holds the own place, and friends can be asked for. */
export const GET: RequestHandler = ({ locals, params, request, url }) =>
	answer(async () => {
		if (request.headers.has('authorization')) {
			const owner = await requireHeadset(locals, request);
			const board = await findChartBoard(params.id, url.searchParams, owner.id);
			return json(board, { headers: { 'Cache-Control': 'private, no-store' } });
		}
		const refusal = tooManyRequests(locals.clientAddress);
		if (refusal) return refusal;
		return publicJson(await findChartBoard(params.id, url.searchParams, undefined));
	});
