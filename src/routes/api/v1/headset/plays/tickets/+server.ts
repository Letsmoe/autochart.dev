import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { headsetToken, requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import { hashContent } from '#lib/server/storage/blobStorage.ts';
import type { RequestHandler } from './$types';

/** The open tickets of the headset, filled up with new ones. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const headsetId = hashContent(new TextEncoder().encode(headsetToken(request))).slice(0, 16);
		return json({ tickets: await services().rankings.openTickets(owner.id, headsetId) });
	});
