import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

/** `{ "isDone": true }` or `{ "isHidden": true }`. */
export const PATCH: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, sectionComments } = services();
		await sharedLevels.access(user, params.id);
		const { isDone, isHidden } = await readJson(request);
		if (typeof isDone === 'boolean') {
			await sectionComments.setDone(params.id, params.commentId, isDone);
		}
		if (typeof isHidden === 'boolean') {
			await sectionComments.setHidden(params.id, params.commentId, isHidden);
		}
		return new Response(null, { status: 204 });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, sectionComments } = services();
		await sharedLevels.access(user, params.id);
		await sectionComments.remove(user, params.id, params.commentId, 'An unfinished level');
		return new Response(null, { status: 204 });
	});
