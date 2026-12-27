import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Removes the level, which is a part of the level `into` by now. */
export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { revision, into } = await readJson(request);
		if (typeof revision !== 'number' || typeof into !== 'string') {
			throw new RequestError(400, 'Name the revision and the other level.');
		}
		await services().headsetLevels.removeMerged(owner, params.id, revision, into);
		return json({});
	});
