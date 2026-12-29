import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { findViewableStage } from '#lib/server/stages/stageRecords.ts';
import type { RequestHandler } from './$types';

/** What a stage holds, to use it in a level. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const stage = await findViewableStage(services().surreal, params.id, locals.user);
		if (!stage) throw new RequestError(404, 'There is no such stage.');
		return json({ content: stage.content }, { headers: { 'cache-control': 'private, no-store' } });
	});

export const PUT: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { name, isPublic } = await readJson(request);
		return json({ stage: await services().stages.change(user, params.id, { name, isPublic }) });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		await services().stages.delete(requireConfirmedUser(locals), params.id);
		return new Response(null, { status: 204 });
	});
