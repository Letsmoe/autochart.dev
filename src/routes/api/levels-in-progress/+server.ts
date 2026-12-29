import { json } from '@sveltejs/kit';
import { answer } from '#lib/server/apiResponse.ts';
import { services } from '#lib/server/app.ts';
import type { RequestHandler } from './$types';

/** Also answers visitors without an account, whose work stays in their browser. */
export const GET: RequestHandler = ({ locals }) =>
	answer(async () => {
		if (!locals.user?.emailVerified) return json({ accountId: '', levels: [] });
		const { id } = locals.user;
		const { levelsInProgress, sharedLevels } = services();
		await sharedLevels.saveOpen(id);
		const shared = await sharedLevels.listOf(id);
		const owners = new Map(shared.map((level) => [level.id, level.ownerName]));
		const [own, others] = await Promise.all([
			levelsInProgress.list(id),
			levelsInProgress.listShared(owners)
		]);
		return json({ accountId: id, levels: [...own, ...others] });
	});
