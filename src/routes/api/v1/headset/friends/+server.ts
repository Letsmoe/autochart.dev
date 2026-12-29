import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** The friends of a headset's owner with their latest plays, and the requests that wait. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const list = await services().headsetFriends.list(owner.id);
		return json(list, { headers: { 'Cache-Control': 'private, no-store' } });
	});
