import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

/** Switches one's own link off. */
export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().scoreLinks.remove(user.id, params.code);
		return new Response(null, { status: 204 });
	});
