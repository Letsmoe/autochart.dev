import { json } from '@sveltejs/kit';
import { answer, readForm } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { readProgressUpload } from '#lib/server/levels/levelsInProgress.ts';
import { RequestError } from '#lib/server/requestError.ts';
import { publishedIdHeader, revisionHeader } from '#lib/shared/levelsInProgress.ts';
import type { RequestHandler } from './$types';

/** The zip of the level, without its song. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const stored = await services().levelsInProgress.content(user, params.id);
		return fileResponse(stored.content, 'application/zip', {
			[revisionHeader]: String(stored.revision),
			[publishedIdHeader]: stored.publishedId
		});
	});

export const PUT: RequestHandler = ({ locals, params, request }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { levelsInProgress, limits } = services();
		if (!limits.progress.allow(user.id)) {
			throw new RequestError(429, 'Too many changes in a short time.');
		}
		const upload = await readProgressUpload(await readForm(request));
		const revision = await levelsInProgress.save(user, params.id, upload);
		return json({ revision, accountId: user.id });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { levelsInProgress, sharedLevels, openLevels } = services();
		await openLevels.closeDeleted(user, params.id);
		await levelsInProgress.remove(user, params.id);
		await sharedLevels.endDeleted(params.id);
		return new Response(null, { status: 204 });
	});
