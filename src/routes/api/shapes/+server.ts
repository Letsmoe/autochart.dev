import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { findModels, publishModel } from '#lib/server/sabers/saberRequests.ts';
import type { ShapePage } from '#lib/shared/sabers.ts';
import type { RequestHandler } from './$types';

/** For the editor: the listed shapes and, with the first page, all of the visitor's own. */
export const GET: RequestHandler = ({ locals, url }) =>
	answer(async () => {
		const { found, hasMore, mine } = await findModels(locals, url.searchParams, 'shape');
		const page: ShapePage = { shapes: found, hasMore, mine };
		return json(page, { headers: { 'cache-control': 'private, no-store' } });
	});

export const POST: RequestHandler = ({ locals, request }) =>
	answer(() => publishModel(locals, request, 'shape'));
