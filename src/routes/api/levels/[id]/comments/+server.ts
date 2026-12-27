import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { parseCommentText } from '#lib/server/levels/comments.ts';
import { viewableLevel } from '#lib/server/levels/viewableLevel.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** `skip` is how many of the newest the page already shows. */
export const GET: RequestHandler = ({ locals, params, url }) =>
	answer(async () => {
		const level = await viewableLevel(locals, params.id);
		const skip = Number(url.searchParams.get('skip'));
		if (!Number.isSafeInteger(skip) || skip < 0) {
			throw new RequestError(400, 'skip has to be a whole number.');
		}
		return json(await services().comments.list(level.id, skip));
	});

export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const level = await viewableLevel(locals, params.id);
		const { text } = await readJson(request);
		const parsed = parseCommentText(text);
		const { comments, limits, activity } = services();
		if (!limits.comments.allow(user.id)) {
			throw new RequestError(429, 'That was a lot of comments. Take a short break.');
		}
		const comment = await comments.add(user, level.id, parsed);
		activity.record(user.id, 'levelCommented', { kind: 'level', id: level.id });
		return json(comment, { status: 201 });
	});
