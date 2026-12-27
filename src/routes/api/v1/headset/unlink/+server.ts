import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { headsetToken, requireHeadset } from '#lib/server/headsets/headsetRequest.ts';
import type { RequestHandler } from './$types';

/** The headset signs itself out. */
export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		await requireHeadset(locals, request);
		await services().headsets.unlinkToken(headsetToken(request));
		return new Response(null, { status: 204 });
	});
