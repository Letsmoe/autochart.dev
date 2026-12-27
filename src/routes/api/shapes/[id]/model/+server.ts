import { answer } from '#lib/server/apiResponse.ts';
import { modelForPreview } from '#lib/server/sabers/saberRequests.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(() => modelForPreview(locals, params.id, 'shape'));
