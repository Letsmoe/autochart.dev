import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { addComment } from '#lib/server/sharing/commentRequests.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, sectionComments } = services();
		await sharedLevels.access(user, params.id);
		return json(await sectionComments.list(params.id, { user, isMapper: true }));
	});

export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		await services().sharedLevels.access(user, params.id);
		return json(await addComment(user, params.id, true, request), { status: 201 });
	});
