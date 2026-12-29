import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { name, tags, isPublic } = await readJson(request);
		const change = { name, tags, isPublic };
		return json({ pattern: await services().patterns.change(user, params.id, change) });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		await services().patterns.delete(requireConfirmedUser(locals), params.id);
		return new Response(null, { status: 204 });
	});
