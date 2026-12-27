import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** Whether the headset may send plays at all. */
export const GET: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const owner = await requireHeadset(locals, request);
		const { hasAgreed, isExcluded } = await services().rankings.participation(owner.id);
		return json({ agreed: hasAgreed, excluded: isExcluded });
	});
