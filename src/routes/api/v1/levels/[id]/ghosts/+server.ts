import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { viewerOfRequest } from '#lib/server/headsets/optionalHeadset.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** For the mod: whom to race on a difficulty. */
export const GET: RequestHandler = ({ locals, params, request, url }) =>
	answer(async () => {
		const choices = await services().rankings.raceChoices({
			levelId: params.id,
			characteristic: url.searchParams.get('characteristic') || 'Standard',
			difficulty: url.searchParams.get('difficulty') || '',
			viewerId: await viewerOfRequest(locals, request)
		});
		if (!choices) throw new RequestError(404, 'There is no leaderboard for this difficulty.');
		// Not kept anywhere, since players can take their agreement back
		return json(choices, { headers: { 'Cache-Control': 'private, no-store' } });
	});
