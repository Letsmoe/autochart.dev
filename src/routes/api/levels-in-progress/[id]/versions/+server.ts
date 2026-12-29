import { json } from '@sveltejs/kit';
import { answer, readForm } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { readVersionRequest } from '#lib/server/versions/versionRequest.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, progressVersions } = services();
		await sharedLevels.requireOwner(user, params.id);
		return json({ versions: await progressVersions.list(params.id) });
	});

export const POST: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, progressVersions, limits } = services();
		if (!limits.progress.allow(user.id)) {
			throw new RequestError(429, 'Too many changes in a short time.');
		}
		await sharedLevels.requireOwner(user, params.id);
		await progressVersions.add(params.id, await readVersionRequest(await readForm(request)));
		return new Response(null, { status: 204 });
	});
