import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** The zip of an older version of one's own level, with its song. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const number = Number(params.number);
		if (!Number.isInteger(number)) throw new RequestError(404, 'There is no such version.');
		const content = await services().publishedVersions.archive(user, params.id, number);
		return fileResponse(content, 'application/zip', { 'Cache-Control': 'private, no-store' });
	});
