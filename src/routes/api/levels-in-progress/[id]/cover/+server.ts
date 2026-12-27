import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		return fileResponse(await services().levelsInProgress.cover(user, params.id), 'image/jpeg', {});
	});
