import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const { openLevels } = services();
		const cover = await openLevels.cover(await openLevels.watched(params.id, locals.user));
		return fileResponse(cover, 'image/jpeg', { 'Cache-Control': 'private, no-store' });
	});
