import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

/** The account's headsets, and whether each has the level as it is now. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		return json(await services().headsets.syncOf(user.id, params.id), {
			headers: { 'Cache-Control': 'private, no-store' }
		});
	});
