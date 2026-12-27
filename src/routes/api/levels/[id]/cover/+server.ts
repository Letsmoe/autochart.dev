import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import { viewableLevel } from '#lib/server/levels/viewableLevel.ts';
import { RequestError } from '#lib/server/requestError.ts';
import type { RequestHandler } from './$types';

/** The cover for those who see a level that is not published, such as the owner of a draft. */
export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const level = await viewableLevel(locals, params.id);
		if (!level.coverHash) throw new RequestError(404, 'This level has no cover.');
		const content = await services().storage.get(level.coverHash);
		return fileResponse(content, 'image/jpeg', { 'Cache-Control': 'private, max-age=300' });
	});
