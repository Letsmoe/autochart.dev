import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { openLevels, sectionComments } = services();
		const { levelId, title } = await openLevels.watched(params.id, user);
		await sectionComments.remove(user, levelId, params.commentId, title);
		return new Response(null, { status: 204 });
	});
