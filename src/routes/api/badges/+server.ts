import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import type { RequestHandler } from './$types';

/** The badges the visitor has not been told about yet. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (!locals.user) return json({ news: [] });
		return json({ news: await services().badges.newsOf(locals.user.id) });
	});

export const POST: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (locals.user) await services().badges.markSeen(locals.user.id);
		return new Response(null, { status: 204 });
	});
