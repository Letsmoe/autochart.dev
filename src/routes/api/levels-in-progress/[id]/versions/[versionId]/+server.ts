import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

/** The zip of the version, without song and cover. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, progressVersions } = services();
		await sharedLevels.requireOwner(user, params.id);
		const content = await progressVersions.content(params.id, params.versionId);
		return fileResponse(content, 'application/zip', { 'Cache-Control': 'private, no-store' });
	});

export const DELETE: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { sharedLevels, progressVersions } = services();
		await sharedLevels.requireOwner(user, params.id);
		await progressVersions.remove(params.id, params.versionId);
		return new Response(null, { status: 204 });
	});
