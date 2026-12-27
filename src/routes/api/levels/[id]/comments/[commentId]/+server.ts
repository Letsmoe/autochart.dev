import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { viewableLevel } from '#lib/server/levels/viewableLevel.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const level = await viewableLevel(locals, params.id);
		await services().comments.remove(user, level, params.commentId);
		return new Response(null, { status: 204 });
	});
