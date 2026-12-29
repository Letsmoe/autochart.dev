import { json } from '@sveltejs/kit';
import { answer, readJson } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { listPatternsOf } from '#lib/server/patterns/patternRecords.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** Also answers visitors without an account, whose patterns stay in the browser. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (!locals.user) return json({ signedIn: false, patterns: [] });
		const patterns = await listPatternsOf(services().surreal, locals.user.id);
		return json({ signedIn: true, patterns });
	});

export const POST: RequestHandler = ({ locals, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { patterns, limits } = services();
		if (!limits.patterns.allow(user.id)) {
			throw new RequestError(429, 'Too many patterns at once. Try again in an hour.');
		}
		const { name, content } = await readJson(request);
		return json({ pattern: await patterns.create(user, name, content) }, { status: 201 });
	});
