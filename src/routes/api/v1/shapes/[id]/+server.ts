import { publicModel } from '#lib/server/sabers/saberRequests.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) => publicModel(locals, params.id, 'shape');
