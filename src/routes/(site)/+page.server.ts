import { services } from '#lib/server/app.ts';
import { startPageChallenge } from '#lib/server/challenges/challengeViews.ts';
import { parseSearchFilters, searchLevels } from '#lib/server/levels/search.ts';
import type { PageServerLoad } from './$types';

const levelsShown = 5;

export const load: PageServerLoad = async ({ locals }) => {
	const { surreal, featuredPlayers } = services();
	const { levels } = await searchLevels(surreal, parseSearchFilters(new URLSearchParams()));
	return {
		recommended: levels.slice(0, levelsShown),
		featured: await featuredPlayers.list(),
		challenge: await startPageChallenge(locals.user?.id || locals.clientAddress)
	};
};
