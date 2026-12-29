import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** Players by a part of their name, for adding them as friends. */
export const GET: RequestHandler = ({ locals, request, url }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const name = url.searchParams.get('name') || '';
		const players = await services().headsetFriends.findPlayers(owner.id, name);
		return json({ players }, { headers: { 'Cache-Control': 'private, no-store' } });
	});
