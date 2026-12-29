import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** The playlists sent to the account's headsets, with the levels they may download. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { headsetPlaylists, settings } = services();
		return json({ playlists: await headsetPlaylists.list(owner.id, settings.origin) });
	});
