import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** The account a headset is linked to, and the songs waiting there. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const songs = await services().headsetSongs.list(owner.id);
		return json({ accountName: owner.name, songs });
	});
