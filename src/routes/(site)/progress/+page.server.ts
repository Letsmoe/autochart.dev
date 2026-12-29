import { services } from '#lib/server/app.ts';
import { requirePageUser } from '#lib/server/auth/guards.ts';
import { agreeToRankings, setPlayerProgress } from '#lib/server/rankings/participationActions.ts';
import { progressRangeOf } from '#lib/shared/rankings/progress.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requirePageUser(locals, url);
	const { rankings } = services();
	const range = progressRangeOf(url.searchParams.get('range'));
	return {
		range,
		participation: await rankings.participation(user.id),
		progress: await rankings.progressOf(user.id, range)
	};
};

export const actions: Actions = {
	agree: agreeToRankings,
	progress: setPlayerProgress
};
