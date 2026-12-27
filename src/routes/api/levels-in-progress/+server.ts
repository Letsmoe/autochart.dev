import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import type { RequestHandler } from './$types';

/** Also answers visitors without an account, whose work stays in their browser. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (!locals.user?.emailVerified) return json({ accountId: '', levels: [] });
		const { id } = locals.user;
		return json({ accountId: id, levels: await services().levelsInProgress.list(id) });
	});
