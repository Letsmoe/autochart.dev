import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { text } = await readJson(request);
		if (typeof text !== 'string' || text.trim() === '') {
			throw new RequestError(400, 'Say what looks wrong.');
		}
		const { rankings, limits } = services();
		if (!limits.playReports.allow(user.id)) {
			throw new RequestError(429, 'That was a lot of reports. Take a short break.');
		}
		await rankings.reportPlay(user.id, params.id, text.trim());
		return new Response(null, { status: 204 });
	});
