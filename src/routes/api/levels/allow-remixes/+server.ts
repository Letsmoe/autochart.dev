import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().levels.allowRemixes(user);
		return new Response(null, { status: 204 });
	});
