import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import { requireConfirmedUser } from '#lib/server/auth/guards.ts';
import { fileResponse } from '#lib/server/levels/fileResponse.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) =>
	answer(async () => {
		const user = requireConfirmedUser(locals);
		const { levelsInProgress, sharedLevels } = services();
		const { ownerId } = await sharedLevels.access(user, params.id);
		const cover = await levelsInProgress.cover({ id: ownerId }, params.id);
		return fileResponse(cover, 'image/jpeg', {});
	});
