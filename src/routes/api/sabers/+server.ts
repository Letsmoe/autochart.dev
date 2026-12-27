import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { findModels, publishModel } from '#lib/server/sabers/saberRequests.ts';
import type { SaberPage } from '#lib/shared/sabers.ts';
import type { RequestHandler } from './$types';

/** For the editor: the listed sabers and, with the first page, all of the visitor's own. */
export const GET: RequestHandler = ({ locals, url }) =>
	answer(async () => {
		const { found, hasMore, mine } = await findModels(locals, url.searchParams, 'saber');
		const page: SaberPage = { sabers: found, hasMore, mine };
		return json(page, { headers: { 'cache-control': 'private, no-store' } });
	});

export const POST: RequestHandler = ({ locals, request }) =>
	answer(() => publishModel(locals, request, 'saber'));
