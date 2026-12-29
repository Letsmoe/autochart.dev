import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { addComment } from '#lib/server/sharing/commentRequests.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const { openLevels, sectionComments } = services();
		const { levelId } = await openLevels.watched(params.id, locals.user);
		return json(await sectionComments.list(levelId, { user: locals.user, isMapper: false }));
	});

export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { levelId } = await services().openLevels.watched(params.id, user);
		return json(await addComment(user, levelId, false, request), { status: 201 });
	});
